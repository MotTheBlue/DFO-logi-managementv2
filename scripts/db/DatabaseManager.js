import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DashboardManager } from '../ui/DashboardManager.js';

export class DatabaseManager {
    static async fetchDatabase() {
        const { data: spData, error: spError } = await supabaseClient
            .from('stockpiles')
            .select('*')
            .order('pinned', { ascending: false });

        console.log("fetchDatabase result:", { dataCount: spData?.length, data: spData, error: spError });

        const { data: tData } = await supabaseClient.from('templates').select('*');
        if (tData) {
            tData.forEach(t => { State.globalTemplates[t.type] = t.items; });
        }

        if (spError) {
            UIManager.showToast("Database locked or connection failed.", "error");
            document.getElementById('tableBody').innerHTML = '<tr><td colspan="7" style="color:#ef4444; text-align:center; padding:30px;">⛔ Access Denied. You are not on the authorized whitelist.</td></tr>';
            return;
        }

        State.globalStockpiles = spData || [];
        State.globalInventories = {};
        State.globalValidItems = {};

        State.globalStockpiles.forEach(row => {
            State.globalInventories[row.id] = row.inventory || [];
            if (!State.globalValidItems[row.type]) State.globalValidItems[row.type] = new Set();
            (row.inventory || []).forEach(item => {
                State.globalValidItems[row.type].add(item.name);
            });
        });

        DashboardManager.renderAll();
        UIManager.populateTypeDropdown();
    }
}
