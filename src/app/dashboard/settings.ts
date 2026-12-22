import {
    requestDisconnectSignalR,
    requestReconnectSignalR,
    requestTestNotification,
    requestTestSound,
    requestUpdateAlarm,
} from '../background/background-messages';
import {
    DEFAULT_MONITORED_PLATFORMS,
    MAX_POLLING_INTERVAL,
    MIN_POLLING_INTERVAL,
    SUPPORTED_MONITORING_PLATFORM_IDS,
    type AiExecutionMode,
    type ExtensionSettings,
    type SupportedMonitoringPlatformId,
} from '../../entities/settings/model';
import { isAllowedAiChatHost } from '../../entities/ai/chat-url';
import {
    hasChatBridgePermission,
    requestAiProviderHostPermission,
    requestChatBridgePermission,
} from '../../shared/browser/permissions';
import type { BackupRepository } from '../../features/backup/repository';
import type { ProposalRepository } from '../../features/proposals/proposal-repository';
import type { SettingsRepository } from '../../features/settings/repository';
import { t, getLanguage, setLanguage, type AppLanguage } from '../../shared/i18n';

interface SettingsFormDependencies {
    readonly backupRepository: Pick<BackupRepository, 'exportAll' | 'importAll'>;
    readonly proposalRepository: Pick<ProposalRepository, 'setQuickTemplate'>;
    readonly settingsRepository: Pick<SettingsRepository, 'get' | 'save' | 'update'> &
        Partial<Pick<SettingsRepository, 'getLanguage' | 'setLanguage'>>;
}

interface SettingsFormOptions {
    readonly repositories: SettingsFormDependencies;
    readonly onSaved?: () => void | Promise<void>;
    readonly onLanguageChanged?: (lang: AppLanguage) => void;
}

type FormField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const PLATFORM_FIELD_IDS = {
    mostaql: 'platform-mostaql',
    khamsat: 'platform-khamsat',
    nafezly: 'platform-nafezly',
} as const satisfies Record<SupportedMonitoringPlatformId, string>;

type StatusTone = 'success' | 'error' | 'info';

const SUPPORTED_BACKUP_SCHEMA_VERSION = 1;
const MAX_BACKUP_IMPORT_BYTES = 5 * 1024 * 1024;
const BACKUP_RECOGNIZED_KEYS = [
    'settings',
    'seenJobs',
    'recentJobs',
    'stats',
    'trackedProjects',
    'prompts',
    'proposalTemplate',
    'notificationsEnabled',
    'runtime',
    'mostaql_pending_autofill',
    'khamsat_pending_autofill',
    'nafezly_pending_autofill',
] as const;
const LEGACY_SENSITIVE_BACKUP_KEYS = ['aiApiKeySecret', 'pendingChatGptPrompt'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function countArrayItems(value: unknown): number {
    return Array.isArray(value) ? value.length : 0;
}

function countObjectItems(value: unknown): number {
    return isRecord(value) ? Object.keys(value).length : 0;
}

export function createSettingsForm(root: Document, options: SettingsFormOptions) {
    const { backupRepository, proposalRepository, settingsRepository } = options.repositories;
    let hideStatusTimer: number | null = null;
    let isBound = false;
    let unsafeDirectControlsRendered = false;
    const unsafeDirectAiEnabled = import.meta.env.WXT_ENABLE_UNSAFE_DIRECT_AI === 'true';

    function getField(id: string): FormField | null {
        const field = root.getElementById(id);

        if (
            field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement ||
            field instanceof HTMLSelectElement
        ) {
            return field;
        }

        return null;
    }

    function getButton(id: string): HTMLButtonElement | null {
        const button = root.getElementById(id);
        return button instanceof HTMLButtonElement ? button : null;
    }

    function getFieldValue(id: string) {
        const field = getField(id);

        if (!field) {
            return null;
        }

        if (field instanceof HTMLInputElement && field.type === 'checkbox') {
            return field.checked;
        }

        return field.value;
    }

    function setFieldValue(id: string, value: string | number | boolean | undefined) {
        const field = getField(id);

        if (!field) {
            return;
        }

        if (field instanceof HTMLInputElement && field.type === 'checkbox') {
            field.checked = Boolean(value);
            return;
        }

        field.value = value == null ? '' : String(value);
    }

    function appendText(parent: HTMLElement, text: string): void {
        parent.append(root.createTextNode(text));
    }

    function createFormGroup(labelText: string, field: FormField, helpText?: string): HTMLElement {
        const group = root.createElement('div');
        const label = root.createElement('label');

        group.className = 'form-group';
        label.htmlFor = field.id;
        label.textContent = labelText;
        group.append(label, field);

        if (helpText) {
            const help = root.createElement('p');

            help.className = 'help-text';
            help.id = `${field.id}Help`;
            help.textContent = helpText;
            field.setAttribute('aria-describedby', help.id);
            group.append(help);
        }

        return group;
    }

    function renderUnsafeDirectAiControls(): void {
        if (!unsafeDirectAiEnabled || unsafeDirectControlsRendered) {
            return;
        }

        unsafeDirectControlsRendered = true;

        const modeSelect = getField('aiExecutionMode');
        if (
            modeSelect instanceof HTMLSelectElement &&
            !modeSelect.querySelector('[value="direct"]')
        ) {
            const directOption = root.createElement('option');

            directOption.value = 'direct';
            directOption.textContent = 'Direct عبر API';
            modeSelect.append(directOption);
        }

        const modeHelp = root.getElementById('aiExecutionModeHelp');
        if (modeHelp instanceof HTMLElement && !modeHelp.dataset.unsafeDirectHelp) {
            modeHelp.dataset.unsafeDirectHelp = 'true';
            modeHelp.append(root.createElement('br'));
            const strong = root.createElement('strong');

            strong.textContent = 'Direct:';
            modeHelp.append(strong);
            appendText(
                modeHelp,
                ' وضع غير آمن للبناءات الجانبية فقط. مفاتيح BYOK تكون مكشوفة داخل سياق المتصفح بعد منح صلاحية المضيف، ومفاتيح Gemini غير المقيدة تتوقف عن العمل بعد 19 يونيو 2026.'
            );
        }

        const mount = root.getElementById('aiDirectSettingsMount');
        if (!(mount instanceof HTMLElement)) {
            return;
        }

        const container = root.createElement('div');
        container.id = 'aiDirectSettings';
        container.className = 'hidden';

        const provider = root.createElement('select');
        provider.id = 'aiProvider';
        provider.className = 'form-control';

        for (const [value, label] of [
            ['openai', 'OpenAI'],
            ['gemini', 'Gemini'],
            ['claude', 'Claude'],
        ] as const) {
            const option = root.createElement('option');

            option.value = value;
            option.textContent = label;
            provider.append(option);
        }

        const model = root.createElement('input');
        model.type = 'text';
        model.id = 'aiModel';
        model.className = 'form-control';
        model.placeholder = 'اكتب اسم النموذج الذي تريد استخدامه';
        model.dir = 'ltr';

        const apiKey = root.createElement('input');
        apiKey.type = 'password';
        apiKey.id = 'aiApiKey';
        apiKey.className = 'form-control';
        apiKey.placeholder = 'أدخل مفتاح الـ API';
        apiKey.dir = 'ltr';
        apiKey.autocomplete = 'off';

        const systemPrompt = root.createElement('textarea');
        systemPrompt.id = 'aiSystemPrompt';
        systemPrompt.rows = 6;
        systemPrompt.className = 'form-control';
        systemPrompt.placeholder = 'تعليمات إضافية تُحقن قبل القالب المختار عند التوليد المباشر.';

        container.append(
            createFormGroup('المزود', provider),
            createFormGroup('اسم النموذج', model),
            createFormGroup(
                'مفتاح API',
                apiKey,
                'يُحفظ المفتاح مؤقتاً في مساحة جلسة الإضافة ولا يدخل في النسخ الاحتياطية، لكنه يظل مستخدماً من المتصفح مباشرة في هذا البناء الجانبي غير الآمن.'
            ),
            createFormGroup('تعليمات النظام المشتركة', systemPrompt)
        );

        mount.replaceChildren(container);
    }

    function parseNumberValue(value: unknown) {
        if (typeof value === 'number') {
            return Math.trunc(value) || 0;
        }

        if (typeof value === 'string') {
            return Number.parseInt(value, 10) || 0;
        }

        return 0;
    }

    function showSaveStatus(
        message = 'تم حفظ التغييرات بنجاح',
        tone: StatusTone = 'success',
        autoHide = true
    ) {
        const status = root.getElementById('saveStatus');

        if (!(status instanceof HTMLElement)) {
            return;
        }

        status.textContent = message;
        status.dataset.tone = tone;
        status.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
        status.classList.add('is-visible');

        if (hideStatusTimer !== null) {
            window.clearTimeout(hideStatusTimer);
            hideStatusTimer = null;
        }

        if (autoHide) {
            hideStatusTimer = window.setTimeout(() => {
                status.classList.remove('is-visible');
                hideStatusTimer = null;
            }, 3500);
        }
    }

    function getErrorMessage(error: unknown): string {
        if (error instanceof Error) {
            return error.message.trim();
        }

        if (typeof error === 'string') {
            return error.trim();
        }

        return '';
    }

    function setButtonBusy(button: HTMLButtonElement | null, busy: boolean) {
        if (!button) {
            return;
        }

        button.disabled = busy;
        button.setAttribute('aria-busy', String(busy));
    }

    function updateAiFieldsVisibility(mode: AiExecutionMode) {
        const directMode = unsafeDirectAiEnabled && mode === 'direct';
        const bridgeMode = mode === 'bridge';

        root.getElementById('aiDirectSettings')?.classList.toggle('hidden', !directMode);
        root.getElementById('aiBridgeSettings')?.classList.toggle('hidden', !bridgeMode);

        for (const fieldId of ['aiProvider', 'aiModel', 'aiApiKey', 'aiSystemPrompt']) {
            const field = getField(fieldId);

            if (field) {
                field.disabled = !directMode;
            }
        }

        const aiModelField = getField('aiModel');
        const aiApiKeyField = getField('aiApiKey');
        const aiChatUrlField = getField('aiChatUrl');

        if (aiModelField instanceof HTMLInputElement) {
            aiModelField.required = directMode;
        }

        if (aiApiKeyField instanceof HTMLInputElement) {
            aiApiKeyField.required = directMode;
        }

        if (aiChatUrlField instanceof HTMLInputElement) {
            aiChatUrlField.disabled = !bridgeMode;
            aiChatUrlField.required = bridgeMode;
        }
    }

    function clearFieldValidity(field: FormField | null) {
        if (!field) {
            return;
        }

        field.setCustomValidity('');
        field.removeAttribute('aria-invalid');
    }

    function validateAiChatUrl(field: HTMLInputElement) {
        const value = field.value.trim();

        if (!value) {
            field.setCustomValidity('يرجى إدخال رابط ChatGPT المفضل.');
            return;
        }

        try {
            const url = new URL(value);

            if (url.protocol !== 'https:' || !isAllowedAiChatHost(url.hostname)) {
                field.setCustomValidity(
                    'استخدم رابطاً يبدأ بـ https:// من chatgpt.com أو chat.openai.com.'
                );
                return;
            }

            field.setCustomValidity('');
        } catch {
            field.setCustomValidity(
                'استخدم رابطاً يبدأ بـ https:// من chatgpt.com أو chat.openai.com.'
            );
        }
    }

    function validateDirectAiFields() {
        const aiModelField = getField('aiModel');
        const aiApiKeyField = getField('aiApiKey');

        if (aiModelField instanceof HTMLInputElement && !aiModelField.value.trim()) {
            aiModelField.setCustomValidity('يرجى إدخال اسم النموذج عند استخدام Direct عبر API.');
        }

        if (aiApiKeyField instanceof HTMLInputElement && !aiApiKeyField.value.trim()) {
            aiApiKeyField.setCustomValidity('يرجى إدخال مفتاح API عند استخدام Direct عبر API.');
        }
    }

    function ensureUnsafeDirectHelpText(): void {
        if (!unsafeDirectAiEnabled) {
            return;
        }

        const modeHelp = root.getElementById('aiExecutionModeHelp');
        if (modeHelp instanceof HTMLElement && !modeHelp.dataset.unsafeDirectHelp) {
            modeHelp.dataset.unsafeDirectHelp = 'true';
            modeHelp.append(root.createElement('br'));
            const strong = root.createElement('strong');

            strong.textContent = 'Direct:';
            modeHelp.append(strong);
            appendText(
                modeHelp,
                ' وضع غير آمن للبناءات الجانبية فقط. مفاتيح BYOK تكون مكشوفة داخل سياق المتصفح بعد منح صلاحية المضيف، ومفاتيح Gemini غير المقيدة تتوقف عن العمل بعد 19 يونيو 2026.'
            );
        }
    }

    function activateTabForField(field: FormField): void {
        const tabPanel = field.closest<HTMLElement>('.tab-content');
        if (!tabPanel || !tabPanel.classList.contains('hidden')) {
            return;
        }

        const tabButton = root.querySelector<HTMLButtonElement>(
            `button.nav-item[aria-controls="${tabPanel.id}"]`
        );
        if (tabButton) {
            tabButton.click();
        } else {
            tabPanel.classList.remove('hidden');
            tabPanel.hidden = false;
        }
    }

    function validateSettingsForm() {
        const mode = (
            unsafeDirectAiEnabled ? String(getFieldValue('aiExecutionMode') ?? 'bridge') : 'bridge'
        ) as AiExecutionMode;

        updateAiFieldsVisibility(mode);

        const settingsFields = Array.from(root.querySelectorAll<FormField>('.form-control')).filter(
            (field) => !field.closest('#promptModal')
        );
        settingsFields.forEach(clearFieldValidity);

        const intervalField = getField('checkInterval');
        if (intervalField instanceof HTMLInputElement) {
            intervalField.min = String(MIN_POLLING_INTERVAL);
            intervalField.max = String(MAX_POLLING_INTERVAL);
        }

        if (mode === 'bridge') {
            const aiChatUrlField = getField('aiChatUrl');

            if (aiChatUrlField instanceof HTMLInputElement) {
                validateAiChatUrl(aiChatUrlField);
            }
        } else {
            validateDirectAiFields();
        }

        for (const field of settingsFields) {
            if (field.disabled) {
                continue;
            }

            if (!field.checkValidity()) {
                activateTabForField(field);
                field.setAttribute('aria-invalid', 'true');
                field.reportValidity();
                showSaveStatus('راجع الحقل المحدد قبل حفظ الإعدادات.', 'error', false);
                return false;
            }

            field.removeAttribute('aria-invalid');
        }

        return true;
    }

    function apply(settings: Partial<ExtensionSettings>) {
        renderUnsafeDirectAiControls();
        ensureUnsafeDirectHelpText();

        const aiExecutionMode =
            unsafeDirectAiEnabled && settings.aiExecutionMode === 'direct' ? 'direct' : 'bridge';

        for (const [platformId, fieldId] of Object.entries(PLATFORM_FIELD_IDS) as Array<
            [SupportedMonitoringPlatformId, string]
        >) {
            setFieldValue(
                fieldId,
                settings.monitoredPlatforms?.[platformId] ?? DEFAULT_MONITORED_PLATFORMS[platformId]
            );
        }
        setFieldValue('keywordsInclude', settings.keywordsInclude);
        setFieldValue('keywordsExclude', settings.keywordsExclude);
        setFieldValue('minBudget', settings.minBudget);
        setFieldValue('minHiringRate', settings.minHiringRate);
        setFieldValue('maxDuration', settings.maxDuration);
        setFieldValue('cat-development', settings.development !== false);
        setFieldValue('cat-ai', settings.ai !== false);
        setFieldValue('cat-all', settings.all !== false);
        setFieldValue('aiExecutionMode', aiExecutionMode);
        setFieldValue('aiProvider', settings.aiProvider || 'openai');
        setFieldValue('aiModel', settings.aiModel || '');
        setFieldValue('aiApiKey', settings.aiApiKey || '');
        setFieldValue('aiSystemPrompt', settings.aiSystemPrompt || '');
        setFieldValue('aiChatUrl', settings.aiChatUrl || 'https://chatgpt.com/');
        setFieldValue('quietHoursEnabled', settings.quietHoursEnabled === true);
        setFieldValue('quietHoursStart', settings.quietHoursStart);
        setFieldValue('quietHoursEnd', settings.quietHoursEnd);
        setFieldValue('checkInterval', settings.interval || 1);
        setFieldValue('systemToggle', settings.systemEnabled !== false);
        setFieldValue('notificationMode', settings.notificationMode || 'auto');
        setFieldValue('settingsLanguageSelect', settings.language || getLanguage());
        updateAiFieldsVisibility(aiExecutionMode);
        void updateChatGptPermissionStatus(settings.aiChatUrl);
    }

    function collectSettings(baseSettings: Partial<ExtensionSettings> = {}): ExtensionSettings {
        const monitoredPlatforms = {
            ...DEFAULT_MONITORED_PLATFORMS,
            ...(baseSettings.monitoredPlatforms ?? {}),
        };

        for (const platformId of SUPPORTED_MONITORING_PLATFORM_IDS) {
            const fieldId = PLATFORM_FIELD_IDS[platformId];
            monitoredPlatforms[platformId] = getFieldValue(fieldId) === true;
        }

        return {
            ...baseSettings,
            monitoredPlatforms,
            keywordsInclude: String(getFieldValue('keywordsInclude') ?? ''),
            keywordsExclude: String(getFieldValue('keywordsExclude') ?? ''),
            minBudget: parseNumberValue(getFieldValue('minBudget')),
            minHiringRate: parseNumberValue(getFieldValue('minHiringRate')),
            maxDuration: parseNumberValue(getFieldValue('maxDuration')),
            development: getFieldValue('cat-development') !== false,
            ai: getFieldValue('cat-ai') !== false,
            all: getFieldValue('cat-all') !== false,
            aiExecutionMode: (unsafeDirectAiEnabled
                ? String(getFieldValue('aiExecutionMode') ?? 'bridge')
                : 'bridge') as ExtensionSettings['aiExecutionMode'],
            aiProvider: String(
                getFieldValue('aiProvider') ?? 'openai'
            ) as ExtensionSettings['aiProvider'],
            aiModel: String(getFieldValue('aiModel') ?? ''),
            aiApiKey: String(getFieldValue('aiApiKey') ?? ''),
            aiSystemPrompt: String(getFieldValue('aiSystemPrompt') ?? ''),
            aiChatUrl: String(getFieldValue('aiChatUrl') ?? 'https://chatgpt.com/'),
            quietHoursEnabled: getFieldValue('quietHoursEnabled') === true,
            quietHoursStart: String(getFieldValue('quietHoursStart') ?? ''),
            quietHoursEnd: String(getFieldValue('quietHoursEnd') ?? ''),
            interval: parseNumberValue(getFieldValue('checkInterval')) || 1,
            systemEnabled: getFieldValue('systemToggle') !== false,
            notificationMode: String(
                getFieldValue('notificationMode') ?? 'auto'
            ) as ExtensionSettings['notificationMode'],
            sound: baseSettings.sound !== false,
            minClientAge: Number(baseSettings.minClientAge ?? 0),
            language:
                (getFieldValue('settingsLanguageSelect') as AppLanguage) ||
                baseSettings.language ||
                getLanguage(),
        };
    }

    async function ensureDirectAiPermissionBeforeSave(
        settings: Pick<ExtensionSettings, 'aiExecutionMode' | 'aiProvider'>
    ): Promise<boolean> {
        if (!unsafeDirectAiEnabled || settings.aiExecutionMode !== 'direct') {
            return true;
        }

        const granted = await requestAiProviderHostPermission(settings.aiProvider);

        if (!granted) {
            showSaveStatus(
                'تعذر حفظ Direct عبر API لأن صلاحية مضيف المزود لم تُمنح.',
                'error',
                false
            );
        }

        return granted;
    }

    async function ensureChatBridgePermissionBeforeSave(
        settings: Pick<ExtensionSettings, 'aiExecutionMode' | 'aiChatUrl'>
    ): Promise<boolean> {
        if (settings.aiExecutionMode !== 'bridge') {
            return true;
        }

        if (await hasChatBridgePermission(settings.aiChatUrl)) {
            return true;
        }

        try {
            const granted = await requestChatBridgePermission(settings.aiChatUrl);

            if (!granted) {
                showSaveStatus(
                    'تعذر حفظ إعدادات ChatGPT لأن صلاحية مضيف ChatGPT لم تُمنح.',
                    'error',
                    false
                );
            }

            return granted;
        } catch (error) {
            console.warn('Failed to request ChatGPT permission before save:', error);
            showSaveStatus(
                'تعذر حفظ إعدادات ChatGPT بسبب خطأ في طلب الصلاحية من المتصفح.',
                'error',
                false
            );
            return false;
        }
    }

    async function updateChatGptPermissionStatus(chatUrl?: string) {
        const statusEl = root.getElementById('chatGptPermissionStatus');
        if (!statusEl) {
            return;
        }

        try {
            const targetUrl =
                chatUrl ?? String(getFieldValue('aiChatUrl') ?? 'https://chatgpt.com/');
            const granted = await hasChatBridgePermission(targetUrl);

            if (granted) {
                statusEl.textContent = t('settings.chatgpt_permission_granted');
                statusEl.className = 'help-text text-success';
            } else {
                statusEl.textContent = t('settings.chatgpt_permission_needed');
                statusEl.className = 'help-text text-warning';
            }
        } catch (error) {
            console.warn('Failed to update ChatGPT permission status:', error);
        }
    }

    async function saveAll(button?: HTMLButtonElement) {
        if (!validateSettingsForm()) {
            return;
        }

        setButtonBusy(button ?? getButton('saveAllBtn'), true);

        let settingsPersisted = false;

        try {
            const draftSettings = collectSettings();

            if (!(await ensureDirectAiPermissionBeforeSave(draftSettings))) {
                return;
            }

            if (!(await ensureChatBridgePermissionBeforeSave(draftSettings))) {
                return;
            }

            const settings = collectSettings(await settingsRepository.get());
            const proposalTemplate =
                (getField('proposalTemplate') as HTMLTextAreaElement | null)?.value ?? '';

            await Promise.all([
                settingsRepository.save(settings),
                proposalRepository.setQuickTemplate(proposalTemplate),
            ]);
            settingsPersisted = true;

            await requestUpdateAlarm(settings.interval);

            if (settings.systemEnabled !== false) {
                if (settings.notificationMode === 'polling') {
                    await requestDisconnectSignalR();
                } else {
                    await requestReconnectSignalR();
                }
            }

            await options.onSaved?.();
            showSaveStatus();
        } catch (error) {
            console.error('Error saving settings:', error);
            showSaveStatus(
                settingsPersisted
                    ? 'تم حفظ الإعدادات، لكن تعذر تحديث خدمة الخلفية. أعد المحاولة إذا لم تتغير حالة الاتصال.'
                    : 'تعذر حفظ الإعدادات. تحقق من مساحة التخزين وحاول مجدداً.',
                'error',
                false
            );
        } finally {
            setButtonBusy(button ?? getButton('saveAllBtn'), false);
        }
    }

    async function toggleSystemEnabled(input: HTMLInputElement) {
        const checked = input.checked;
        const previous = !checked;
        let persisted = false;

        input.disabled = true;
        input.setAttribute('aria-busy', 'true');

        try {
            await settingsRepository.update({ systemEnabled: checked });
            persisted = true;
            await requestUpdateAlarm();
            await options.onSaved?.();
            showSaveStatus(checked ? 'تم تفعيل المراقبة.' : 'تم إيقاف المراقبة.');
        } catch (error) {
            console.error('Error toggling monitoring:', error);
            if (!persisted) {
                input.checked = previous;
                showSaveStatus('تعذر تغيير حالة المراقبة. حاول مرة أخرى.', 'error', false);
            } else {
                showSaveStatus(
                    'تم حفظ حالة المراقبة، لكن تعذر تحديث خدمة الخلفية. أعد المحاولة إذا لم تتغير الحالة.',
                    'error',
                    false
                );
            }
        } finally {
            input.disabled = false;
            input.setAttribute('aria-busy', 'false');
        }
    }

    async function exportBackup(button?: HTMLButtonElement) {
        setButtonBusy(button ?? getButton('exportBackupBtn'), true);

        try {
            const data = await backupRepository.exportAll();
            const json = JSON.stringify(data, null, 2);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = root.createElement('a');
            const date = new Date().toISOString().split('T')[0];

            link.href = url;
            link.download = `rasid_backup_${date}.json`;
            link.style.display = 'none';
            root.body?.appendChild(link);
            try {
                link.click();
            } finally {
                link.remove();
                URL.revokeObjectURL(url);
            }
            showSaveStatus('تم تجهيز ملف النسخة الاحتياطية.', 'success');
        } catch (error) {
            console.error('Error exporting backup:', error);
            showSaveStatus('تعذر تصدير النسخة الاحتياطية. حاول مرة أخرى.', 'error', false);
        } finally {
            setButtonBusy(button ?? getButton('exportBackupBtn'), false);
        }
    }

    function createBackupImportSummary(snapshot: unknown): string {
        if (!isRecord(snapshot)) {
            throw new Error('Invalid backup payload.');
        }

        const version = snapshot.schemaVersion;

        if (
            version !== undefined &&
            version !== SUPPORTED_BACKUP_SCHEMA_VERSION &&
            version !== String(SUPPORTED_BACKUP_SCHEMA_VERSION)
        ) {
            throw new Error('Unsupported backup version.');
        }

        if (
            !BACKUP_RECOGNIZED_KEYS.some((key) =>
                Object.prototype.hasOwnProperty.call(snapshot, key)
            )
        ) {
            throw new Error('Invalid backup payload.');
        }

        const settings = isRecord(snapshot.settings) ? snapshot.settings : {};
        const hasLegacyApiKey =
            typeof settings.aiApiKey === 'string' && settings.aiApiKey.trim().length > 0;
        const hasSensitiveKeys =
            hasLegacyApiKey ||
            LEGACY_SENSITIVE_BACKUP_KEYS.some((key) =>
                Object.prototype.hasOwnProperty.call(snapshot, key)
            );

        const summaryLines = [
            'سيتم استبدال بيانات راصد الحالية بالبيانات الموجودة في ملف النسخة الاحتياطية:',
            '',
            `- الإعدادات: ${Object.prototype.hasOwnProperty.call(snapshot, 'settings') ? 'موجودة' : 'غير موجودة'}`,
            `- أوامر AI: ${countArrayItems(snapshot.prompts)}`,
            `- المشاريع المتتبعة: ${countObjectItems(snapshot.trackedProjects)}`,
            `- المشاريع الحديثة: ${countArrayItems(snapshot.recentJobs)}`,
            `- المشاريع المعروفة: ${countArrayItems(snapshot.seenJobs)}`,
            `- نص العرض الافتراضي: ${typeof snapshot.proposalTemplate === 'string' ? 'موجود' : 'غير موجود'}`,
            '',
        ];

        summaryLines.push(
            hasSensitiveKeys
                ? 'تنبيه: يحتوي الملف على حقول حساسة أو قديمة. سيتم تجاهل مفاتيح API ومطالبات ChatGPT المؤقتة، وسيتم مسح مفتاح API الحالي من جلسة الإضافة.'
                : 'لا يحتوي الملخص على مفاتيح API أو مطالبات ChatGPT المؤقتة.'
        );
        summaryLines.push('', 'هل تريد المتابعة؟');

        return summaryLines.join('\n');
    }

    function isSupportedBackupFile(file: File) {
        return file.name.toLowerCase().endsWith('.json') && file.size <= MAX_BACKUP_IMPORT_BYTES;
    }

    function importBackup(event: Event) {
        const input = event.currentTarget as HTMLInputElement | null;
        const file = input?.files?.[0];

        if (!file) {
            return;
        }

        if (!isSupportedBackupFile(file)) {
            showSaveStatus(
                'اختر ملف JSON لا يتجاوز 5 ميجابايت لاستيراد النسخة الاحتياطية.',
                'error',
                false
            );
            input.value = '';
            return;
        }

        showSaveStatus('جاري قراءة ملف النسخة الاحتياطية...', 'info', false);

        const reader = new FileReader();
        reader.onload = async (loadEvent) => {
            try {
                const text =
                    typeof loadEvent.target?.result === 'string' ? loadEvent.target.result : '{}';
                const data: unknown = JSON.parse(text);
                const summary = createBackupImportSummary(data);

                if (!window.confirm(summary)) {
                    showSaveStatus('تم إلغاء استيراد النسخة الاحتياطية.', 'info');
                    return;
                }

                showSaveStatus('جاري استيراد النسخة الاحتياطية...', 'info', false);
                await backupRepository.importAll(data);
                try {
                    const importedSettings = await settingsRepository.get();
                    await requestUpdateAlarm(importedSettings.interval);
                    if (importedSettings.systemEnabled !== false) {
                        if (importedSettings.notificationMode === 'polling') {
                            await requestDisconnectSignalR();
                        } else {
                            await requestReconnectSignalR();
                        }
                    }
                } catch (syncError) {
                    console.warn('Failed to resync background after backup import:', syncError);
                }
                showSaveStatus(
                    'تم استيراد النسخة الاحتياطية بنجاح. سيتم إعادة تحميل الصفحة.',
                    'success',
                    false
                );
                window.setTimeout(() => {
                    window.location.reload();
                }, 900);
            } catch (error) {
                console.error('Error parsing backup:', error);
                showSaveStatus(
                    error instanceof Error && error.message === 'Unsupported backup version.'
                        ? 'إصدار ملف النسخة الاحتياطية غير مدعوم.'
                        : error instanceof Error && error.message === 'Invalid backup payload.'
                          ? 'ملف النسخة الاحتياطية غير صالح.'
                          : 'حدث خطأ أثناء استيراد الملف.',
                    'error',
                    false
                );
            }
        };
        reader.onerror = () => {
            showSaveStatus('تعذر قراءة ملف النسخة الاحتياطية.', 'error', false);
        };

        reader.readAsText(file);
        input.value = '';
    }

    function bind() {
        if (isBound) {
            return;
        }

        isBound = true;
        renderUnsafeDirectAiControls();

        root.getElementById('saveAllBtn')?.addEventListener('click', (event) => {
            void saveAll(event.currentTarget as HTMLButtonElement);
        });

        root.getElementById('testNotificationBtn')?.addEventListener('click', (event) => {
            const button = event.currentTarget as HTMLButtonElement;
            if (button.disabled) {
                return;
            }

            setButtonBusy(button, true);
            showSaveStatus('جاري إرسال إشعار تجريبي...', 'info', false);

            const startTime = performance.now();
            void requestTestNotification()
                .then(() => {
                    const elapsed = Math.round(performance.now() - startTime);
                    console.info(`[inspection] testNotification completed in ${elapsed}ms`);
                    showSaveStatus('تم إرسال الإشعار التجريبي.');
                })
                .catch((error) => {
                    const elapsed = Math.round(performance.now() - startTime);
                    console.warn(`[inspection] testNotification failed after ${elapsed}ms:`, error);
                    const detail = getErrorMessage(error);

                    console.error('Error testing notification:', error);
                    showSaveStatus(
                        detail
                            ? `تعذر إرسال الإشعار التجريبي: ${detail}`
                            : 'تعذر إرسال الإشعار التجريبي.',
                        'error',
                        false
                    );
                })
                .finally(() => {
                    setButtonBusy(button, false);
                });
        });

        root.getElementById('testSoundBtn')?.addEventListener('click', (event) => {
            const button = event.currentTarget as HTMLButtonElement;
            if (button.disabled) {
                return;
            }

            setButtonBusy(button, true);
            showSaveStatus('جاري تشغيل صوت تجريبي...', 'info', false);

            const startTime = performance.now();
            void requestTestSound()
                .then(() => {
                    const elapsed = Math.round(performance.now() - startTime);
                    console.info(`[inspection] testSound completed in ${elapsed}ms`);
                    showSaveStatus('تم تشغيل صوت الإشعار التجريبي.');
                })
                .catch((error) => {
                    const elapsed = Math.round(performance.now() - startTime);
                    console.warn(`[inspection] testSound failed after ${elapsed}ms:`, error);
                    console.error('Error testing sound:', error);
                    showSaveStatus('تعذر تشغيل صوت الإشعار التجريبي.', 'error', false);
                })
                .finally(() => {
                    setButtonBusy(button, false);
                });
        });

        root.getElementById('systemToggle')?.addEventListener('change', (event) => {
            const input = event.currentTarget as HTMLInputElement;
            void toggleSystemEnabled(input);
        });

        getField('aiExecutionMode')?.addEventListener('change', (event) => {
            const select = event.currentTarget as HTMLSelectElement;
            updateAiFieldsVisibility(
                (unsafeDirectAiEnabled ? select.value : 'bridge') as AiExecutionMode
            );
        });

        async function handleGrantChatGptPermission(button: HTMLButtonElement) {
            const aiChatUrlField = getField('aiChatUrl');
            if (aiChatUrlField instanceof HTMLInputElement) {
                validateAiChatUrl(aiChatUrlField);
                if (!aiChatUrlField.checkValidity()) {
                    aiChatUrlField.setAttribute('aria-invalid', 'true');
                    aiChatUrlField.reportValidity();
                    showSaveStatus('راجع رابط ChatGPT المحدد قبل طلب الصلاحية.', 'error', false);
                    return;
                }
                aiChatUrlField.removeAttribute('aria-invalid');
            }

            setButtonBusy(button, true);

            try {
                const chatUrl = String(getFieldValue('aiChatUrl') ?? 'https://chatgpt.com/');
                const granted = await requestChatBridgePermission(chatUrl);
                const statusEl = root.getElementById('chatGptPermissionStatus');

                if (statusEl) {
                    if (granted) {
                        statusEl.textContent = 'تم منح صلاحية ChatGPT بنجاح ✓';
                        statusEl.className = 'help-text text-success';
                        showSaveStatus('تم منح صلاحية ChatGPT بنجاح.');
                    } else {
                        statusEl.textContent = 'تم رفض صلاحية ChatGPT.';
                        statusEl.className = 'help-text text-danger';
                        showSaveStatus('تم رفض منح صلاحية ChatGPT.', 'error', false);
                    }
                }
            } catch (error) {
                console.warn('Failed to grant ChatGPT permission:', error);
                const statusEl = root.getElementById('chatGptPermissionStatus');
                if (statusEl) {
                    statusEl.textContent = 'تعذر طلب الصلاحية من المتصفح.';
                    statusEl.className = 'help-text text-danger';
                }
                showSaveStatus('تعذر طلب الصلاحية من المتصفح.', 'error', false);
            } finally {
                setButtonBusy(button, false);
            }
        }

        getField('aiChatUrl')?.addEventListener('input', () => {
            void updateChatGptPermissionStatus();
        });

        getField('settingsLanguageSelect')?.addEventListener('change', (event) => {
            void (async () => {
                const target = event.target as HTMLSelectElement;
                const newLang = target.value as AppLanguage;
                if (newLang === 'ar' || newLang === 'en') {
                    setLanguage(newLang);
                    if (settingsRepository.setLanguage) {
                        await settingsRepository.setLanguage(newLang);
                    }
                    await settingsRepository.update({ language: newLang });
                    options.onLanguageChanged?.(newLang);
                }
            })();
        });

        getField('aiChatUrl')?.addEventListener('change', () => {
            void updateChatGptPermissionStatus();
        });

        root.getElementById('grantChatGptPermissionBtn')?.addEventListener('click', (event) => {
            void handleGrantChatGptPermission(event.currentTarget as HTMLButtonElement);
        });

        root.getElementById('exportBackupBtn')?.addEventListener('click', (event) => {
            void exportBackup(event.currentTarget as HTMLButtonElement);
        });

        root.getElementById('importBackupBtn')?.addEventListener('click', () => {
            (getField('importBackupInput') as HTMLInputElement | null)?.click();
        });

        getField('importBackupInput')?.addEventListener('change', importBackup);
    }

    function destroy() {
        if (hideStatusTimer !== null) {
            window.clearTimeout(hideStatusTimer);
            hideStatusTimer = null;
        }
    }

    return {
        apply,
        bind,
        destroy,
        showSaveStatus,
    };
}
