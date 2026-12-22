import type { GenerateProposalResponse } from '../../features/proposals/proposal-contract';
import {
    requestDownloadZip,
    requestGenerateProposal,
    requestOpenChatBridgePrompt,
    type OpenChatBridgePromptFailureReason,
} from '../background/background-messages';
import type { AiRequestContext } from '../../entities/ai/model';
import type { PromptRepository } from '../../features/proposals/prompt-repository';
import type { ProposalRepository } from '../../features/proposals/proposal-repository';
import type { TrackingRepository } from '../../features/monitoring/tracking-repository';
import type {
    PlatformAutofillDraft,
    PlatformContentServices,
    PlatformPromptDraft,
    ProposalGenerationResult,
} from '../../platforms/contracts';

interface PlatformContentServiceDependencies {
    readonly promptRepository: Pick<PromptRepository, 'list' | 'save'>;
    readonly proposalRepository: Pick<ProposalRepository, 'getQuickTemplate' | 'queueAutofill'>;
    readonly trackingRepository: Pick<TrackingRepository, 'list' | 'isTracked' | 'toggle'>;
}

function normalizeProposalGenerationResult(
    response: GenerateProposalResponse
): ProposalGenerationResult {
    if (!response.success) {
        return {
            kind: 'error',
            message: response.error ?? 'Unknown AI generation error.',
        };
    }

    if (response.mode === 'direct') {
        return {
            kind: 'direct',
            proposal: response.proposal,
            provider: response.provider,
            model: response.model,
        };
    }

    return {
        kind: 'bridge',
        prompt: response.prompt,
        chatUrl: response.chatUrl,
    };
}

function getBridgeFailureMessage(reason: OpenChatBridgePromptFailureReason): string {
    switch (reason) {
        case 'permission-denied':
            return 'لم تُمنح صلاحية فتح ChatGPT. يرجى تفعيل الصلاحية من إعدادات الإضافة (لوحة التحكم) والمحاولة مرة أخرى.';
        case 'unsupported':
            return 'المتصفح لا يدعم فتح جسر ChatGPT من الإضافة الحالية.';
        case 'tab-open-failed':
            return 'تعذر فتح أو تفعيل تبويب ChatGPT.';
        case 'injection-failed':
            return 'تم فتح ChatGPT لكن تعذر تجهيز المطالبة تلقائياً.';
    }
}

const MAX_BRIDGE_PROMPT_LENGTH = 20_000;

function clampString(value: string | undefined, maxLength: number): string | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }

    return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function sanitizeAiRequestContext(context: AiRequestContext): AiRequestContext {
    const sanitized: Record<string, unknown> = { ...context };

    const fieldLimits: ReadonlyArray<readonly [keyof AiRequestContext, number]> = [
        ['title', 300],
        ['description', 8_000],
        ['budget', 1_000],
        ['duration', 1_000],
        ['clientName', 1_000],
        ['clientType', 1_000],
        ['url', 2_048],
        ['category', 1_000],
        ['publishDate', 1_000],
        ['projectId', 1_000],
        ['projectStatus', 1_000],
        ['hiringRate', 1_000],
        ['openProjects', 1_000],
        ['underwayProjects', 1_000],
        ['clientJoined', 1_000],
        ['communications', 1_000],
    ];

    for (const [key, limit] of fieldLimits) {
        const value = context[key];
        if (typeof value === 'string') {
            sanitized[key] = clampString(value, limit);
        }
    }

    if (Array.isArray(context.tags)) {
        sanitized.tags = context.tags
            .slice(0, 30)
            .map((tag) => clampString(String(tag), 1_000) ?? '');
    } else if (typeof context.tags === 'string') {
        sanitized.tags = clampString(context.tags, 1_000);
    }

    if (Array.isArray(context.attachments)) {
        sanitized.attachments = context.attachments.slice(0, 10).map((att, index) => {
            const rawName = typeof att.name === 'string' ? att.name.trim() : '';
            return {
                name: (rawName || `مرفق ${index + 1}`).slice(0, 200),
                ...(typeof att.url === 'string' && att.url.trim()
                    ? { url: att.url.trim().slice(0, 2_048) }
                    : {}),
            };
        });
    }

    return sanitized as unknown as AiRequestContext;
}

export function createPlatformContentServices(
    deps: PlatformContentServiceDependencies
): PlatformContentServices {
    return {
        prompts: {
            list() {
                return deps.promptRepository.list();
            },
            save(draft: PlatformPromptDraft) {
                return deps.promptRepository.save(draft);
            },
        },
        tracking: {
            list() {
                return deps.trackingRepository.list();
            },
            isTracked(projectId, platformId) {
                return deps.trackingRepository.isTracked(projectId, platformId);
            },
            toggle(project) {
                return deps.trackingRepository.toggle(project);
            },
        },
        proposals: {
            getQuickTemplate() {
                return deps.proposalRepository.getQuickTemplate();
            },
            async generate(templateId: string, context: AiRequestContext) {
                const response = await requestGenerateProposal({
                    templateId,
                    context: sanitizeAiRequestContext(context),
                });

                return normalizeProposalGenerationResult(response);
            },
            queueAutofill(draft: PlatformAutofillDraft) {
                return deps.proposalRepository.queueAutofill(draft);
            },
            async openBridgePrompt(prompt: string, chatUrl?: string) {
                const boundedPrompt =
                    prompt.length > MAX_BRIDGE_PROMPT_LENGTH
                        ? prompt.slice(0, MAX_BRIDGE_PROMPT_LENGTH)
                        : prompt;
                const result = await requestOpenChatBridgePrompt(boundedPrompt, chatUrl);

                if (!result.success) {
                    throw new Error(getBridgeFailureMessage(result.reason));
                }
            },
        },
        downloads: {
            async downloadZip(filename, files) {
                const result = await requestDownloadZip(filename, files);

                if (!result.success) {
                    throw new Error(result.error ?? 'Unknown ZIP download error.');
                }
            },
        },
        toast(message) {
            console.info('[platform-content]', message);
        },
    };
}
