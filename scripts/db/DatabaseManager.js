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

        const { data: iconData } = await supabaseClient.from('item_data').select('*');
        State.globalItemData = {};
        State.globalItemCategory = {};
        State.globalItemsConfig = {};
        State.globalNameToCodename = {};
        State.globalCodenameToName = {};
        if (iconData) {
            iconData.forEach(item => {
                const lowerName = item.name ? item.name.toLowerCase() : "";
                const lowerCode = item.codename ? item.codename.toLowerCase() : "";
                
                if (item.name) {
                    State.globalItemData[lowerName] = item.image;
                    State.globalNameToCodename[lowerName] = item.codename;
                    if (item.ItemCategory) State.globalItemCategory[lowerName] = item.ItemCategory;
                }
                if (item.codename) {
                    State.globalItemData[lowerCode] = item.image;
                    State.globalNameToCodename[lowerCode] = item.codename;
                    State.globalCodenameToName[lowerCode] = item.name;
                    if (item.ItemCategory) State.globalItemCategory[lowerCode] = item.ItemCategory;
                }
                if (item.crate_amount) {
                    State.globalItemsConfig[item.name] = item.crate_amount;
                    State.globalItemsConfig[item.codename] = item.crate_amount;
                    State.globalItemsConfig[item.name.toLowerCase()] = item.crate_amount;
                    State.globalItemsConfig[item.codename.toLowerCase()] = item.crate_amount;
                }
            });
        }

        const { data: sData } = await supabaseClient.from('item_settings').select('*, item_data(*)');
        State.dirtyItems = new Set();
        State.globalItemSettings = {};
        if (sData) {
            sData.forEach(item => {
                if (item.item_data) {
                    const baseName = item.item_data.name;
                    const settingsObj = {
                        codename: item.codename,
                        is_pinned: item.is_pinned,
                        priority: item.priority || 0,
                        target: item.target || 0,
                        target_crates: Math.round((item.target || 0) / (item.item_data.crate_amount || 1)),
                        is_dynamic: item.is_dynamic !== false,
                        item_icon: item.item_data.image || ""
                    };
                    
                    State.globalItemSettings[baseName] = settingsObj;
                    State.globalItemSettings[item.codename] = settingsObj;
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
