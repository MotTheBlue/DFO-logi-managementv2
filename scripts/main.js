import { supabaseClient } from './api/SupabaseClient.js';
import { Settings } from './core/Settings.js';
import { AuthManager } from './auth/AuthManager.js';
import { DashboardManager } from './ui/DashboardManager.js';
import { StockpileManager } from './features/StockpileManager.js';
import { InventoryManager } from './features/InventoryManager.js';
import { UploadManager } from './features/UploadManager.js';
import { UIManager } from './ui/UIManager.js';
import { GlobalInventoryManager } from './features/GlobalInventoryManager.js';
import { ApprovalManager } from './features/ApprovalManager.js';
import { State } from './core/State.js';
import { DatabaseManager } from './db/DatabaseManager.js';

// Initialize Settings
Settings.loadSettings();
Settings.applySettingsToUI();

// Attach global event listeners that are purely JS
DashboardManager.attachEventListeners();

// Window load and Auth State Change
window.onload = async function() { 
    UIManager.initClocks();
    try {
        await AuthManager.initializeAuth();

        // Back to Top button logic
        window.addEventListener('scroll', () => {
            const btn = document.getElementById('backToTopBtn');
            const pinnedItems = document.getElementById('pinnedItemsSection');
            if (btn && pinnedItems) {
                const rect = pinnedItems.getBoundingClientRect();
                if (rect.bottom < 0) {
                    btn.style.display = 'block';
                } else {
                    btn.style.display = 'none';
                }
            }
        });

        // Search global item
        const sGlobal = document.getElementById('searchGlobalItem');
        if (sGlobal) {
            sGlobal.addEventListener('input', () => {
                GlobalInventoryManager.renderAll();
            });
        }
        
        let dpToggle = document.getElementById('toggleDynamicPriority');
        if (dpToggle) {
            dpToggle.checked = State.globalSettings && State.globalSettings['dynamic_priority'] === 'true';
        }
    } catch (err) {
        console.error("Initialization error:", err);
    }
};

// Expose needed methods to global window object for inline HTML event listeners
window.signInWithDiscord = () => AuthManager.signInWithDiscord();
window.closeAllMenus = () => UIManager.closeAllMenus();
window.processUpload = (isFacility) => UploadManager.processUpload(isFacility);
window.openSettingsModal = () => {
    Settings.loadSettings();
    document.getElementById('settingsModal').style.display = 'flex';
};
window.toggleSetting = (key, value) => {
    Settings.toggleSetting(key, value);
    DashboardManager.renderAll();
};
window.DashboardManager = DashboardManager;
window.DatabaseManager = DatabaseManager;

window.actionTogglePinnedFromModal = (e) => StockpileManager.actionTogglePinnedFromModal(e);
window.actionRenameFromModal = (e) => StockpileManager.actionRenameFromModal(e);
window.actionCopyScodeFromModal = (e) => StockpileManager.actionCopyScodeFromModal(e);
window.actionEditScodeFromModal = (e) => StockpileManager.actionEditScodeFromModal(e);
window.actionDeleteStockpileFromModal = (e) => StockpileManager.actionDeleteStockpileFromModal(e);
window.inlineEditTarget = (btn, id, itemName, target) => InventoryManager.inlineEditTarget(btn, id, itemName, target);
window.toggleGoalsHex = (id) => DashboardManager.toggleGoalsHex(id);
window.GlobalInventoryManager = GlobalInventoryManager;
window.InventoryManager = InventoryManager;
window.toggleMarkMissingItem = (btn, itemName) => InventoryManager.toggleMarkMissingItem(btn, itemName);
window.signOut = () => AuthManager.signOut();
window.UploadManager = UploadManager;

window.openUploadModal = async () => {
    let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
    const legacyMode = Settings.get('legacy_csv_upload');

    if (legacyMode) {
        document.getElementById('uploadModal').style.display = 'flex';
        document.getElementById('modalUploadTitleText').innerText = "Upload CSV";
        
        let inputSec = document.getElementById('uploadInputSection');
        if (inputSec) inputSec.style.display = 'block';
        let prevSec = document.getElementById('uploadPreviewSection');
        if (prevSec) prevSec.style.display = 'none';
        let csvInput = document.getElementById('csvInput');
        if (csvInput) csvInput.value = '';

        document.getElementById('uploadLegacyButtons').style.display = 'flex';
        let pBtns = document.getElementById('uploadPreviewButtons');
        if (pBtns) pBtns.style.display = 'none';
        
        UploadManager.updateUploadButtons(null, true);
    } else {
        try {
            const text = await navigator.clipboard.readText();
            if (!text || text.trim() === "") {
                UIManager.showToast("Clipboard is empty or could not be read.", "error");
                return;
            }
            
            let data = UploadManager.parseCSVData(text.trim());
            if (!data) return; // Toast is shown in parseCSVData if invalid

            UploadManager.pendingUploadData = data;
            
            document.getElementById('uploadModal').style.display = 'flex';
            document.getElementById('modalUploadTitleText').innerText = "Upload Preview";
            
            let inputSec = document.getElementById('uploadInputSection');
            if (inputSec) inputSec.style.display = 'none';
            let prevSec = document.getElementById('uploadPreviewSection');
            if (prevSec) prevSec.style.display = 'flex';
            
            UploadManager.updateUploadButtons(data, false);
            
            const mdContainer = document.getElementById('uploadPreviewMetadata');
            if (mdContainer) {
                mdContainer.innerHTML = `
                    <div><strong>Category:</strong> ${UIManager.escapeHtml(data.hex)}</div>
                    <div><strong>POI:</strong> ${UIManager.escapeHtml(data.poi)}</div>
                    <div><strong>Type:</strong> <span style="color:var(--warning);">${UIManager.escapeHtml(data.type)}</span></div>
                    <div><strong>Name:</strong> ${UIManager.escapeHtml(data.name)}</div>
                    ${data.coords ? `<div><strong>Coords:</strong> ${UIManager.escapeHtml(data.coords)}</div>` : ''}
                `;
            }
            
            document.getElementById('uploadPreviewSearch').value = '';
            UploadManager.renderUploadPreview();
            
        } catch (err) {
            UIManager.showToast("Clipboard permission denied or failed to read. Use legacy mode.", "error");
            console.error(err);
        }
    }
};

window.openTargetManager = () => InventoryManager.openTargetManager();
window.applyMarkedTargets = () => InventoryManager.applyMarkedTargets();
window.commitTargetsToDatabase = () => InventoryManager.commitTargetsToDatabase();
window.filterTargetList = () => InventoryManager.filterTargetList();

// Ensure clicking outside a modal closes it
window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.style.display = "none";
    }
    
    // Hide uploadTutorial if clicked outside of it and its toggle button
    const uploadTutorial = document.getElementById('uploadTutorial');
    const uploadTutorialBtn = document.getElementById('uploadTutorialBtn');
    if (uploadTutorial && uploadTutorial.style.display !== 'none') {
        if (!uploadTutorial.contains(event.target) && !uploadTutorialBtn.contains(event.target)) {
            uploadTutorial.style.display = 'none';
        }
    }
};

window.toggleTutorial = (id) => {
    const tutorials = ['stockpileTutorial', 'facilityTutorial', 'regimentTutorial', 'crateTutorial', 'uploadTutorial'];
    const el = document.getElementById(id);
    if(el) {
        const isCurrentlyVisible = el.style.display !== 'none';
        tutorials.forEach(tId => {
            const tEl = document.getElementById(tId);
            if (tEl) tEl.style.display = 'none';
        });
        if (!isCurrentlyVisible) {
            el.style.display = 'block';
        }
    }
};

// Close info bubbles when clicking outside
document.addEventListener('click', (e) => {
    const tutorials = ['stockpileTutorial', 'facilityTutorial', 'regimentTutorial', 'crateTutorial', 'uploadTutorial'];
    const isInsideBubble = tutorials.some(tId => {
        const el = document.getElementById(tId);
        return el && el.contains(e.target);
    });
    const isToggleBtn = e.target.closest && (
        e.target.closest('#uploadTutorialBtn') ||
        e.target.closest('[onclick*="toggleTutorial"]')
    );
    if (!isInsideBubble && !isToggleBtn) {
        tutorials.forEach(tId => {
            const tEl = document.getElementById(tId);
            if (tEl) tEl.style.display = 'none';
        });
    }
});

window.toggleManagerMenu = () => { const el = document.getElementById('managerMenuDropdown'); if(el) el.style.display = el.style.display === 'none' ? 'flex' : 'none'; };

window.actionToggleHiddenFromModal = (e) => StockpileManager.actionToggleHiddenFromModal(e);

window.ApprovalManager = ApprovalManager;
window.openApprovals = () => ApprovalManager.openApprovals();
