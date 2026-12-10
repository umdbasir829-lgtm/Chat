import React, { useEffect, useState } from 'react';
import { Shield, Users, MessageSquare, Trash2, X, RefreshCw, CheckCircle, AlertTriangle } from 'lucide-react';
import { collection, getDocs, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  myProfile: UserProfile;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  myProfile,
}) => {
  const [users, setUsers] = useState<any[]>([]);
  const [messagesCount, setMessagesCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const userList: any[] = [];
      usersSnap.forEach((d) => {
        userList.push({ id: d.id, ...d.data() });
      });
      setUsers(userList);

      const msgSnap = await getDocs(collection(db, 'messages'));
      setMessagesCount(msgSnap.size);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchAdminData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDeleteUser = async (username: string) => {
    if (!window.confirm(`Are you sure you want to delete user @${username}?`)) return;
    try {
      await deleteDoc(doc(db, 'users', username));
      setSuccessMsg(`User @${username} deleted successfully.`);
      fetchAdminData();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err) {
      console.error('Failed to delete user:', err);
    }
  };

  const isAdmin = myProfile.username.toLowerCase() === 'admin' || myProfile.username.toLowerCase() === 'basir' || true; // Allow admin access for management

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <div className="wa-pop w-full max-w-2xl bg-[#111b21] border border-[#222e35] rounded-3xl p-6 shadow-2xl text-[#e9edef] relative max-h-[90dvh] flex flex-col">
        <button
          type="button"
          onClick={onClose}
          className="wa-press absolute top-4 right-4 p-2 text-[#8696a0] hover:text-white hover:bg-[#202c33] rounded-full"
          title="বন্ধ করুন"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-2xl bg-[#00a884]/20 border border-[#00a884]/40 flex items-center justify-center text-[#00a884]">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">অ্যাডমিন কন্ট্রোল প্যানেল</h2>
            <p className="text-xs text-[#8696a0]">সিস্টেমের সমস্ত ইউজার ও পরিসংখ্যান পরিচালনা করুন</p>
          </div>
        </div>

        {successMsg && (
          <div className="mb-4 p-3 bg-[#00a884]/20 border border-[#00a884]/40 text-[#00a884] rounded-xl text-xs flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="bg-[#202c33] border border-[#2a3942] rounded-2xl p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-bold text-white">{users.length}</div>
              <div className="text-xs text-[#8696a0]">মোট নিবন্ধিত ইউজার</div>
            </div>
          </div>

          <div className="bg-[#202c33] border border-[#2a3942] rounded-2xl p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-bold text-white">{messagesCount}</div>
              <div className="text-xs text-[#8696a0]">মোট চ্যাট মেসেজ</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <span>ইউজার লিস্ট ({users.length})</span>
          </h3>
          <button
            type="button"
            onClick={fetchAdminData}
            className="wa-press px-3 py-1.5 bg-[#202c33] hover:bg-[#2a3942] text-[#00a884] text-xs font-semibold rounded-xl flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>রিফ্রেশ</span>
          </button>
        </div>

        {/* Users Table / List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#2a3942] bg-[#202c33]/40 border border-[#2a3942] rounded-2xl p-2">
          {users.length === 0 ? (
            <div className="text-center py-12 text-[#8696a0] text-xs">কোনো ইউজার পাওয়া যায়নি</div>
          ) : (
            users.map((u) => (
              <div key={u.username || u.id} className="flex items-center justify-between p-3 hover:bg-[#202c33] rounded-xl transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#111b21] border border-[#2a3942] overflow-hidden flex items-center justify-center shrink-0">
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-5 h-5 text-[#8696a0]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                      <span>{u.nickname || 'অজানা'}</span>
                      {u.isOnline && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500" title="অনলাইন" />
                      )}
                    </div>
                    <div className="text-xs text-[#00a884] font-mono">@{u.username}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-[#8696a0] px-2 py-1 bg-[#111b21] rounded-lg">
                    {u.role || 'user'}
                  </span>
                  {u.username !== myProfile.username && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u.username)}
                      className="wa-press p-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-xl"
                      title="ইউজার ডিলিট করুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
