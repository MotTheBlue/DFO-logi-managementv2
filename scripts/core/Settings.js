export class SettingsManager {
    constructor() {
        this.logiPreferences = { group_hex: true, enable_reordering: false, hexOrder: [], cardOrder: {}, extend_filter_to_modal: true, legacy_csv_upload: false };
        this.onChangeCallbacks = [];
    }

    loadSettings() {
        try {
            let stored = localStorage.getItem('logi_preferences_local');
            if (stored) {
                this.logiPreferences = { ...this.logiPreferences, ...JSON.parse(stored) };
            }
        } catch(e) { 
            console.error("Error loading settings", e); 
        }
    }

    applySettingsToUI() {
        const hexGroupEl = document.getElementById('settingHexGroup');
        if (hexGroupEl) hexGroupEl.checked = this.logiPreferences.group_hex;
        const reorderEl = document.getElementById('settingEnableReorder');
        if (reorderEl) reorderEl.checked = this.logiPreferences.enable_reordering;
        const extendFilterEl = document.getElementById('settingExtendFilter');
        if (extendFilterEl) extendFilterEl.checked = this.logiPreferences.extend_filter_to_modal;
        const legacyCsvEl = document.getElementById('settingLegacyCsv');
        if (legacyCsvEl) legacyCsvEl.checked = this.logiPreferences.legacy_csv_upload;
    }

    toggleSetting(key, value) {
        this.logiPreferences[key] = value;
        localStorage.setItem('logi_preferences_local', JSON.stringify(this.logiPreferences));
        this.notifyChange();
    }

    onSettingsChange(callback) {
        this.onChangeCallbacks.push(callback);
    }

    notifyChange() {
        this.onChangeCallbacks.forEach(cb => cb());
    }

    get(key) {
        return this.logiPreferences[key];
    }
}

export const Settings = new SettingsManager();
