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

        const { data: sData } = await supabaseClient.from('item_settings').select('*');
        State.dirtyItems = new Set();
        if (sData) {
            State.globalItemSettings = {};
            State.globalItemsConfig = {};
            sData.forEach(item => {
                State.globalItemSettings[item.item_name] = {
                    is_pinned: item.is_pinned,
                    priority: item.priority || 0,
                    target: item.target || 0,
                    target_crates: item.target_crates || 0,
                    is_dynamic: item.is_dynamic !== false,
                    item_icon: item.item_icon || ""
                };
                if (item.crate_amount) {
                    State.globalItemsConfig[item.item_name] = item.crate_amount;
                }
            });
        }

        const { data: iconData } = await supabaseClient.from('item_data').select('*');
        if (iconData) {
            State.globalItemData = {};
            iconData.forEach(item => {
                if (item.icon_name) {
                    State.globalItemData[item.icon_name.toLowerCase()] = item.icon_source;
                }
            });
        }

        const { data: gData } = await supabaseClient.from('global_settings').select('*');
        if (gData) {
            State.globalSettings = {};
            gData.forEach(g => {
                State.globalSettings[g.key] = g.value;
            });
        }

        const { data: usersData } = await supabaseClient.from('users').select('discord_id, name, avatar_url');
        State.globalUsersMap = {};
        if (usersData) {
            usersData.forEach(u => State.globalUsersMap[u.discord_id] = u);
        }

        if (spError) {
            UIManager.showToast("Database locked or connection failed.", "error");
            document.getElementById('tableBody').innerHTML = '<tr><td colspan="7" style="color:#ef4444; text-align:center; padding:30px;">⛔ Access Denied. You are not on the authorized whitelist.</td></tr>';
            return;
        }

        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';
        State.globalStockpiles = (spData || []).filter(sp => hasManagerAccess || !sp.hidden);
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
