import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

export class AuthManager {
    static async handleSessionState(session) {
        try {
            const loginBtn = document.getElementById('loginBtn');
            const tableBody = document.getElementById('tableBody');
            const uploadBtn = document.getElementById('stockpileUploadBtn');

            if (session) {
                State.globalUser = session.user;
                let discordId = State.globalUser.user_metadata?.provider_id || State.globalUser.identities?.[0]?.id || State.globalUser.id;

                if (discordId === '333961787039023105') {
                    State.globalUserRole = 'elevated';
                } else {
                    const { data: wlData, error: wlError } = await supabaseClient
                        .from('whitelist')
                        .select('access_level')
                        .eq('discord_id', discordId)
                        .maybeSingle();

                    if (wlData) {
                        State.globalUserRole = wlData.access_level || 'basic';
                    } else {
                        const { data: config } = await supabaseClient.from('discord_config').select('*').eq('id', 1).maybeSingle();
                        if (config && config.server_id) {
                            try {
                                if (!session.provider_token) {
                                    console.error("No Discord provider_token found in session!");
                                } else {
                                    const res = await fetch(`https://discord.com/api/users/@me/guilds/${config.server_id}/member`, {
                                        headers: { Authorization: `Bearer ${session.provider_token}` }
                                    });

                                    if (res.ok) {
                                        const memberData = await res.json();
                                        const roles = memberData.roles || [];

                                        if (config.role_elevated && roles.includes(config.role_elevated)) {
                                            State.globalUserRole = 'elevated';
                                        } else if (config.role_basic && roles.includes(config.role_basic)) {
                                            State.globalUserRole = 'basic';
                                        }
                                    }
                                }
                            } catch (err) {
                                console.error("Error fetching Discord roles:", err);
                            }
                        }
                    }

                    if (!State.globalUserRole) {
                        UIManager.showToast("Access Denied. You are not on the whitelist or lack required Discord roles.", "error");
                        this.signOut();
                        return;
                    }
                }

                if (loginBtn) loginBtn.style.display = 'none';
                if (uploadBtn) uploadBtn.style.display = 'block';

                const discordName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || 'User';

                const userBadge = document.getElementById('userBadge');
                let roleText = 'User';
                let roleClass = 'role-basic';
                let clickAttr = '';

                if (discordId === '333961787039023105') {
                    roleText = 'Admin';
                    roleClass = 'role-admin';
                    clickAttr = `onclick="window.location.href='http://127.0.0.1:5500/admin/admin_offline.html'"`;
                } else if (State.globalUserRole === 'elevated') {
                    roleText = 'Manager';
                    roleClass = 'role-manager';
                    clickAttr = `onclick="window.location.href='http://127.0.0.1:5500/admin/admin_offline.html'"`;
                }

                if (userBadge) {
                    userBadge.innerHTML = `<span class="role ${roleClass}" ${clickAttr} style="cursor:pointer;">${roleText}</span> <span style="font-size:14px; margin-right: 8px;">${UIManager.escapeHtml(discordName)}</span> <button class="btn btn-danger" style="height:28px; padding: 0 10px; font-size:12px; border-radius: 6px;" onclick="signOut()" title="Logout"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right: 4px;"><path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>Logout</button>`;
                    userBadge.style.display = 'flex';
                }

                if (State.globalUserRole === 'elevated') {
                    const fdCard = document.getElementById('facilityDatabaseCard');
                    if (fdCard) fdCard.style.display = 'block';
                    let fCheck = document.getElementById('facilityUploadBtn');
                    if (fCheck) fCheck.style.display = 'flex';
                } else {
                    const fdCard = document.getElementById('facilityDatabaseCard');
                    if (fdCard) fdCard.style.display = 'none';
                    let fCheck = document.getElementById('facilityUploadBtn');
                    if (fCheck) fCheck.style.display = 'none';
                }

                const giCard = document.getElementById('globalInventoryCard');
                if (giCard) giCard.style.display = 'block';

                document.querySelectorAll('.filters input, .filters select').forEach(el => el.disabled = false);

                if (tableBody) tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 30px;">⏳ Fetching database...</td></tr>';
                DatabaseManager.fetchDatabase();

                if (window.location.hash || window.location.search) {
                    history.replaceState(null, null, window.location.pathname);
                }
            } else {
                State.globalUser = null;
                State.globalUserRole = null;
                if (loginBtn) loginBtn.style.display = 'flex';
                if (uploadBtn) uploadBtn.style.display = 'none';

                const userBadge = document.getElementById('userBadge');
                if (userBadge) userBadge.style.display = 'none';

                document.querySelectorAll('.filters input, .filters select').forEach(el => el.disabled = true);
                if (tableBody) tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #94a3b8; padding: 30px;">🔒 Please log in using Discord to view the database.</td></tr>';

                const facilityCard = document.getElementById('facilityDatabaseCard');
                if (facilityCard) facilityCard.style.display = 'none';

                const ftb = document.getElementById('facilityTableBody');
                if (ftb) ftb.innerHTML = '';

                const giCard = document.getElementById('globalInventoryCard');
                if (giCard) giCard.style.display = 'none';

                const goalsSection = document.getElementById('goalsSection');
                if (goalsSection) goalsSection.style.display = 'none';
                
                const pinnedItemsSection = document.getElementById('pinnedItemsSection');
                if (pinnedItemsSection) pinnedItemsSection.style.display = 'none';
            }
        } catch (error) {
            console.error("Error in handleSessionState:", error);
            UIManager.showToast("An internal error occurred while loading the application.", "error");
        }
    }

    static async signInWithDiscord() {
        const redirectUrl = window.location.origin + window.location.pathname;
        const { error } = await supabaseClient.auth.signInWithOAuth({
            provider: 'discord',
            options: {
                scopes: 'identify guilds guilds.members.read',
                redirectTo: redirectUrl
            }
        });
        if (error) UIManager.showToast(error.message, "error");
    }

    static async signOut() {
        await supabaseClient.auth.signOut();
        localStorage.clear();
        sessionStorage.clear();
        history.replaceState(null, null, window.location.pathname);

        UIManager.showToast("Successfully logged out.", "success");
        State.resetDatabaseData();
    }
}
