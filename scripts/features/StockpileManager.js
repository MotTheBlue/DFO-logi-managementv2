import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

export class StockpileManager {
    static async actionTogglePinned(event, id) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        UIManager.closeAllMenus();
        
        let canPin = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRole === 'user';
        if (!canPin) { UIManager.showToast("Action restricted.", "error"); return; }
        
        let sp = State.globalStockpiles.find(s => s.id === id);
        if (sp) { 
            const { error } = await supabaseClient.from('stockpiles').update({ pinned: !sp.pinned }).eq('id', id);
            if (error) {
                UIManager.showToast(error.message, "error");
            } else {
                UIManager.showToast(!sp.pinned ? "Stockpile pinned." : "Stockpile unpinned.", "success");
                DatabaseManager.fetchDatabase();
            }
        }
    }

    static async actionTogglePinnedFromModal(event) {
        if (!State.currentModalId) return;
        await this.actionTogglePinned(event, State.currentModalId);
    }

    static async actionRename(event, id) {
        if(event) { event.preventDefault(); event.stopPropagation(); }
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }
        
        let sp = State.globalStockpiles.find(s => s.id === id);
        if (!sp) return;
        
        let currentDisplayName = sp.display_name || sp.name;
        let newName = await UIManager.customPrompt("Enter new display name for this entry:", currentDisplayName);
        if (!newName || newName.trim() === "" || newName === currentDisplayName) return;
        
        const { error } = await supabaseClient.from('stockpiles').update({ display_name: newName.trim() }).eq('id', id);
        if (error) UIManager.showToast(error.message, "error");
        else {
            UIManager.showToast("Display name updated successfully.", "success");
            DatabaseManager.fetchDatabase();
        }
    }

    static async actionRenameFromModal(event) {
        if (!State.currentModalId) return;
        await this.actionRename(event, State.currentModalId);
    }

    static async actionCopyScodeFromModal(event) {
        if (!State.currentModalId) return;
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        if (!sp) return;
        
        if (sp.scode) {
            navigator.clipboard.writeText(sp.scode).then(() => {
                UIManager.showToast("Stockpile code copied to clipboard!", "success");
            }).catch(err => {
                UIManager.showToast("Failed to copy code: " + err, "error");
            });
        } else {
            UIManager.showToast("This stockpile does not have an access code.", "info");
        }
    }

    static async actionEditScodeFromModal(event) {
        if (!State.currentModalId) return;
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        if (!sp) return;

        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }

        let validCode = false;
        let newScode = null;
        let currentCode = sp.scode || "";
        while (!validCode) {
            newScode = await UIManager.customPrompt("Enter new 6-digit access code (or leave empty to remove):", currentCode);
            if (newScode === null) return; // cancelled
            if (newScode.trim() === "") {
                newScode = null;
                validCode = true;
            } else if (/^\d{6}$/.test(newScode.trim())) {
                newScode = newScode.trim();
                validCode = true;
            } else {
                await UIManager.customPrompt("Invalid code! It must be exactly 6 digits. Press Confirm to try again.", currentCode);
            }
        }

        const { error } = await supabaseClient.from('stockpiles').update({ scode: newScode }).eq('id', sp.id);
        if (error) {
            UIManager.showToast(error.message, "error");
        } else {
            UIManager.showToast("Stockpile code updated successfully.", "success");
            DatabaseManager.fetchDatabase();
        }
    }

    static async actionDeleteStockpileFromModal(event) {
        if (!State.currentModalId) return;
        let id = State.currentModalId;
        let sp = State.globalStockpiles.find(s => s.id === id);
        if (!sp) return;

        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';

        if (!hasManagerAccess) {
            UIManager.showToast("You do not have permission to delete this stockpile.", "error");
            return;
        }

        if (await UIManager.customConfirm(`Are you sure you want to permanently delete '${sp.name}'?`)) {
            const { error } = await supabaseClient.from('stockpiles').delete().eq('id', id);
            if (error) {
                UIManager.showToast(error.message, "error");
            } else {
                UIManager.showToast("Stockpile deleted.", "success");
                document.getElementById('invModal').style.display = 'none';
                DatabaseManager.fetchDatabase();
            }
        }
    }

    static async actionToggleHiddenFromModal(event) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (!State.currentModalId) return;
        let sp = State.globalStockpiles.find(s => s.id === State.currentModalId);
        if (!sp) return;
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        if (!hasManagerAccess) { UIManager.showToast("Action restricted.", "error"); return; }
        
        let newHidden = !sp.hidden;
        const { error } = await supabaseClient.from('stockpiles').update({ hidden: newHidden }).eq('id', sp.id);
        if (error) {
            UIManager.showToast(error.message, "error");
        } else {
            sp.hidden = newHidden;
            UIManager.showToast(newHidden ? "Stockpile is now restricted to Managers." : "Stockpile is now public.", "success");
            
            // Dynamically update the button instead of re-rendering the whole header (which closes the menu)
            let toggleBtn = document.getElementById('modalHiddenToggleBtn');
            if (toggleBtn) {
                if (newHidden) {
                    toggleBtn.title = 'Make Public';
                    toggleBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-eye-off"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>';
                } else {
                    toggleBtn.title = 'Restrict to Managers';
                    toggleBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-eye"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
                }
            }
            
            // Fetch database in background to update table
            DatabaseManager.fetchDatabase();
        }
    }
}
