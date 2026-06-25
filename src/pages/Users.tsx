import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Users as UsersIcon, Send, Mail } from 'lucide-react';
import toast from 'react-hot-toast';

export const Users: React.FC = () => {
  const { orgId, role } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    if (!orgId || role !== 'admin') return;

    const fetchData = async () => {
      try {
        setLoading(true);
        // Fetch current members
        const { data: membersData, error: membersError } = await supabase
          .from('organization_members')
          .select(`
            role,
            profiles:user_id (email, full_name)
          `)
          .eq('org_id', orgId);

        if (!membersError && membersData) {
          // If public.profiles exists, use it, fallback to users if they named it that way.
          setMembers(membersData);
        } else {
          // Fallback if they are using 'users' instead of 'profiles'
           const { data: membersDataFallback } = await supabase
            .from('organization_members')
            .select(`
              role,
              users:user_id (email, full_name)
            `)
            .eq('org_id', orgId);
           if(membersDataFallback) setMembers(membersDataFallback);
        }

        // Fetch pending invites
        const { data: invitesData, error: invitesError } = await supabase
          .from('organization_invites')
          .select('*')
          .eq('org_id', orgId);

        if (!invitesError && invitesData) {
          setInvites(invitesData);
        }
      } catch (err) {
        console.error('Error fetching users:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [orgId, role]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;

    setInviting(true);
    try {
      const { error } = await supabase
        .from('organization_invites')
        .insert({ org_id: orgId, email: inviteEmail, role: 'user' });

      if (error) throw error;
      
      toast.success('Invite sent successfully!');
      setInvites([...invites, { id: Math.random().toString(), email: inviteEmail, role: 'user', created_at: new Date().toISOString() }]);
      setInviteEmail('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to send invite');
    } finally {
      setInviting(false);
    }
  };

  if (role !== 'admin') {
    return <div className="p-8 text-center text-error">Access Denied. Admins only.</div>;
  }

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto">
      <div className="mb-8">
        <h1 className="text-headline-lg font-display text-primary mb-2">Team Management</h1>
        <p className="text-body-lg text-on-surface-variant">Manage organization members and send invites.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Member List */}
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant overflow-hidden">
            <div className="p-4 border-b border-surface-variant bg-surface-bright flex items-center gap-3">
              <UsersIcon size={20} className="text-primary" />
              <h2 className="text-title-md text-on-surface">Active Members</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-on-surface-variant text-label-caps border-b border-surface-variant">
                    <th className="px-6 py-3 font-semibold">User</th>
                    <th className="px-6 py-3 font-semibold">Email</th>
                    <th className="px-6 py-3 font-semibold">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-variant">
                  {loading ? (
                    <tr><td colSpan={3} className="px-6 py-8 text-center text-on-surface-variant">Loading members...</td></tr>
                  ) : members.length === 0 ? (
                    <tr><td colSpan={3} className="px-6 py-8 text-center text-on-surface-variant">No members found.</td></tr>
                  ) : (
                    members.map((member, idx) => {
                      const userData = member.profiles || member.users || {};
                      return (
                        <tr key={idx} className="hover:bg-surface-container-lowest transition-colors">
                          <td className="px-6 py-4 font-medium text-on-surface">{userData.full_name || 'N/A'}</td>
                          <td className="px-6 py-4 text-on-surface-variant">{userData.email || 'N/A'}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2 py-1 rounded-md text-xs font-medium uppercase tracking-wider ${member.role === 'admin' ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container text-on-surface'}`}>
                              {member.role}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant overflow-hidden">
            <div className="p-4 border-b border-surface-variant bg-surface-bright flex items-center gap-3">
              <Mail size={20} className="text-primary" />
              <h2 className="text-title-md text-on-surface">Pending Invites</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-on-surface-variant text-label-caps border-b border-surface-variant">
                    <th className="px-6 py-3 font-semibold">Email</th>
                    <th className="px-6 py-3 font-semibold">Role</th>
                    <th className="px-6 py-3 font-semibold">Sent On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-variant">
                  {loading ? (
                    <tr><td colSpan={3} className="px-6 py-8 text-center text-on-surface-variant">Loading invites...</td></tr>
                  ) : invites.length === 0 ? (
                    <tr><td colSpan={3} className="px-6 py-8 text-center text-on-surface-variant">No pending invites.</td></tr>
                  ) : (
                    invites.map(invite => (
                      <tr key={invite.id} className="hover:bg-surface-container-lowest transition-colors">
                        <td className="px-6 py-4 text-on-surface font-medium">{invite.email}</td>
                        <td className="px-6 py-4">
                          <span className="bg-surface-container px-2 py-1 rounded-md text-xs uppercase tracking-wider">
                            {invite.role}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-on-surface-variant text-sm">
                          {new Date(invite.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Invite Form */}
        <div>
          <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant p-6 sticky top-6">
            <h2 className="text-title-lg font-display text-on-surface mb-4">Invite New User</h2>
            <form onSubmit={handleInvite} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="user@example.com"
                />
              </div>
              <button
                type="submit"
                disabled={inviting || !inviteEmail}
                className="w-full bg-primary hover:bg-primary/90 text-on-primary font-bold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                <Send size={18} />
                {inviting ? 'Sending...' : 'Send Invite'}
              </button>
            </form>
            <div className="mt-4 text-sm text-on-surface-variant">
              <p>Invited users can join this organization automatically when they sign up with the matching email address.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
