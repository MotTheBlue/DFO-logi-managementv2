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
                    State.globalUserRole = 'admin';
                } else {
                    const { data: userData, error: userError } = await supabaseClient
                        .from('users')
                        .select('access_level, restrictions')
                        .eq('discord_id', discordId)
                        .maybeSingle();

                    if (userData) {
                        State.globalUserRole = userData.access_level || 'recruit';
                        State.globalUserRestrictions = userData.restrictions || {};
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
                                            State.globalUserRole = 'manager';
                                        } else if (config.role_basic && roles.includes(config.role_basic)) {
                                            State.globalUserRole = 'user';
                                        } else if (config.role_facility && roles.includes(config.role_facility)) {
                                            State.globalUserRole = 'recruit';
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
                    
                    if (State.globalUserRestrictions && State.globalUserRestrictions.can_access === false) {
                        UIManager.showToast("Your access to the website has been revoked.", "error");
                        this.signOut();
                        return;
                    }
                }

                if (loginBtn) loginBtn.style.display = 'none';
                let isUserOrHigher = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRole === 'user';
                if (uploadBtn) uploadBtn.style.display = isUserOrHigher ? 'inline-block' : 'none';

                const discordName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || 'User';

                const userBadge = document.getElementById('userBadge');
                let roleText = 'Recruit';
                let roleClass = 'role-basic';
                let clickAttr = '';

                if (State.globalUserRole === 'admin') {
                    roleText = 'Admin ▾';
                    roleClass = 'role-admin';
                    clickAttr = `onclick="window.toggleAdminMenu && window.toggleAdminMenu(this)"`;
                    
                    if (!window.toggleAdminMenu) {
                        window.toggleAdminMenu = function(el) {
                            let menu = el.nextElementSibling;
                            if (menu && menu.classList.contains('admin-menu')) {
                                if (menu.style.opacity === '0' || menu.style.opacity === '') {
                                    menu.style.opacity = '1';
                                    menu.style.visibility = 'visible';
                                    menu.style.transform = 'translateY(0)';
                                } else {
                                    menu.style.opacity = '0';
                                    menu.style.visibility = 'hidden';
                                    menu.style.transform = 'translateY(-10px)';
                                }
                            }
                        };
                        document.addEventListener('click', function(e) {
                            if (!e.target.closest('.admin-dropdown-wrapper')) {
                                document.querySelectorAll('.admin-menu').forEach(m => {
                                    m.style.opacity = '0';
                                    m.style.visibility = 'hidden';
                                    m.style.transform = 'translateY(-10px)';
                                });
                            }
                        });
                    }
                } else if (State.globalUserRole === 'manager') {
                    roleText = 'Manager';
                    roleClass = 'role-manager';
                    clickAttr = `onclick="window.location.href='/managers.html'"`;
                } else if (State.globalUserRole === 'user') {
                    roleText = 'User';
                    roleClass = 'role-basic';
                }

                if (State.globalUserRestrictions && State.globalUserRestrictions.managers_access && State.globalUserRole !== 'admin') {
                    clickAttr = `onclick="window.location.href='/managers.html'"`;
                }

                let roleHtml = `<span class="role ${roleClass}" ${clickAttr} style="cursor:pointer;">${roleText}</span>`;
                
                if (State.globalUserRole === 'admin') {
                    roleHtml = `
                    <div class="admin-dropdown-wrapper" style="position: relative; display: inline-block;">
                        ${roleHtml}
                        <div class="admin-menu" style="position: absolute; top: 100%; left: 0; margin-top: 8px; background: rgba(15,23,42,0.95); border: 1px solid var(--panel-border); border-radius: 6px; overflow: hidden; opacity: 0; visibility: hidden; transform: translateY(-10px); transition: all 0.2s ease; z-index: 100; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
                            <a href="/admin/admin.html" style="display: block; padding: 8px 12px; color: white; text-decoration: none; font-size: 12px; white-space: nowrap; border-bottom: 1px solid var(--panel-border);" onmouseover="this.style.background='rgba(255,255,255,0.1)'" onmouseout="this.style.background='transparent'">🛡️ Admin Dashboard</a>
                            <a href="/managers.html" style="display: block; padding: 8px 12px; color: white; text-decoration: none; font-size: 12px; white-space: nowrap;" onmouseover="this.style.background='rgba(255,255,255,0.1)'" onmouseout="this.style.background='transparent'">📊 Managers Dashboard</a>
                        </div>
                    </div>`;
                }

                if (userBadge) {
                    userBadge.innerHTML = `${roleHtml} <span style="font-size:14px; margin-right: 8px; margin-left: 8px;">${UIManager.escapeHtml(discordName)}</span> <button class="btn btn-danger" style="height:28px; padding: 0 10px; font-size:12px; border-radius: 6px;" onclick="signOut()" title="Logout"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right: 4px;"><path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>Logout</button>`;
                    userBadge.style.display = 'flex';
                    userBadge.style.alignItems = 'center';
                }

                let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRestrictions?.managers_access;

                const fdCard = document.getElementById('facilityDatabaseCard');
                const facilityBtn = document.getElementById('facilityUploadBtn');
                if (fdCard) {
                    fdCard.style.display = hasManagerAccess ? 'flex' : 'none';
                }
                if (facilityBtn) {
                    facilityBtn.style.display = (hasManagerAccess && isUserOrHigher) ? 'inline-block' : 'none';
                }

                const giCard = document.getElementById('globalInventoryCard');
                const csCard = document.getElementById('crateSettingsCard');
                if (giCard) {
                    giCard.style.display = hasManagerAccess ? 'flex' : 'none';
                }
                if (csCard) {
                    csCard.style.display = hasManagerAccess ? 'flex' : 'none';
                }
                
                const sdCard = document.getElementById('stockpileDatabaseCard');
                if (sdCard) {
                    sdCard.style.display = 'flex';
                }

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

                const sdCard = document.getElementById('stockpileDatabaseCard');
                if (sdCard) sdCard.style.display = 'none';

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
