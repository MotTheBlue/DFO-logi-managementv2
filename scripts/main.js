import { supabaseClient } from './api/SupabaseClient.js';
import { Settings } from './core/Settings.js';
import { AuthManager } from './auth/AuthManager.js';
import { DashboardManager } from './ui/DashboardManager.js';
import { StockpileManager } from './features/StockpileManager.js';
import { InventoryManager } from './features/InventoryManager.js';
import { UploadManager } from './features/UploadManager.js';
import { UIManager } from './ui/UIManager.js';
import { GlobalInventoryManager } from './features/GlobalInventoryManager.js';

// Initialize Settings
Settings.loadSettings();
Settings.applySettingsToUI();

// Attach global event listeners that are purely JS
DashboardManager.attachEventListeners();

// Window load and Auth State Change
window.onload = async function() { 
    UIManager.initClocks();
    try {
        const { data: { session }, error } = await supabaseClient.auth.getSession();
        if (error) console.error("Get session error:", error);
        AuthManager.handleSessionState(session);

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

    supabaseClient.auth.onAuthStateChange((event, session) => {
        console.log("Auth state changed:", event);
        AuthManager.handleSessionState(session);
    });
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

window.actionTogglePinnedFromModal = (e) => StockpileManager.actionTogglePinnedFromModal(e);
window.actionRenameFromModal = (e) => StockpileManager.actionRenameFromModal(e);
window.actionCopyScodeFromModal = (e) => StockpileManager.actionCopyScodeFromModal(e);
window.actionEditScodeFromModal = (e) => StockpileManager.actionEditScodeFromModal(e);
window.actionDeleteStockpileFromModal = (e) => StockpileManager.actionDeleteStockpileFromModal(e);
window.inlineEditTarget = (btn, id, itemName, target) => InventoryManager.inlineEditTarget(btn, id, itemName, target);
window.toggleGoalsHex = (id) => DashboardManager.toggleGoalsHex(id);
window.GlobalInventoryManager = GlobalInventoryManager;
window.toggleMarkMissingItem = (btn, itemName) => InventoryManager.toggleMarkMissingItem(btn, itemName);
window.signOut = () => AuthManager.signOut();

window.openUploadModal = (isFacility) => {
    document.getElementById('uploadModal').style.display = 'flex';
    if (isFacility) {
        document.getElementById('modalUploadTitleText').innerText = "Upload Facility CSV";
        document.getElementById('regularUploadSubmit').style.display = 'none';
        document.getElementById('facilityUploadSubmit').style.display = 'block';
    } else {
        document.getElementById('modalUploadTitleText').innerText = "Upload Stockpile CSV";
        document.getElementById('regularUploadSubmit').style.display = 'block';
        document.getElementById('facilityUploadSubmit').style.display = 'none';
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
};

window.toggleTutorial = (id) => {
    const tutorials = ['stockpileTutorial', 'facilityTutorial', 'regimentTutorial', 'crateTutorial'];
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

window.toggleManagerMenu = () => { const el = document.getElementById('managerMenuDropdown'); if(el) el.style.display = el.style.display === 'none' ? 'flex' : 'none'; };

window.actionToggleHiddenFromModal = (e) => StockpileManager.actionToggleHiddenFromModal(e);

import { ApprovalManager } from './features/ApprovalManager.js';
window.ApprovalManager = ApprovalManager;
window.openApprovals = () => ApprovalManager.openApprovals();

