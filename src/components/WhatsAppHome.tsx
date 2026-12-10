import React, { useState } from 'react';
import {
  Camera,
  QrCode,
  UserPlus,
  Trash2,
  Search,
  MessageSquare,
  User,
  CheckCheck,
  Check,
  X,
  Shield
} from 'lucide-react';
import { Contact, UserProfile } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface WhatsAppHomeProps {
  myProfile: UserProfile;
  contacts: Contact[];
  activeOnlineUsers: Array<{ username: string; nickname: string; avatarUrl?: string; isOnline: boolean }>;
  onSelectContact: (contact: Contact) => void;
  onAddContact: (username: string) => void;
  onDeleteContact: (username: string) => void;
  onOpenMyQR: () => void;
  onOpenScanQR: () => void;
  onEditProfile: () => void;
  onOpenAdminPanel?: () => void;
  isSearchingUser: boolean;
  searchUserError: string | null;
}

export const WhatsAppHome: React.FC<WhatsAppHomeProps> = ({
  myProfile,
  contacts,
  onSelectContact,
  onAddContact,
  onDeleteContact,
  onOpenMyQR,
  onOpenScanQR,
  onEditProfile,
  onOpenAdminPanel,
  isSearchingUser,
  searchUserError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [addUsernameInput, setAddUsernameInput] = useState('');
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);

  const filteredContacts = contacts.filter((c) => {
    return (
      c.nickname.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.username.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUsernameInput.trim()) return;
    const clean = addUsernameInput.trim().toLowerCase().replace('@', '');
    onAddContact(clean);
  };

  const formatTimestamp = (ts?: number) => {
    if (!ts) return '';
    const date = new Date(ts);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="fixed inset-0 z-10 flex flex-col w-full h-full bg-[#111b21] text-[#e9edef] overflow-hidden select-none">
      {/* Top Header - User Profile & Action Icons */}
      <header className="h-16 pt-safe px-4 bg-[#202c33] flex items-center justify-between border-b border-[#2a3942] shrink-0 z-20">
        <button
          type="button"
          onClick={onEditProfile}
          className="wa-press flex items-center gap-3 min-w-0 text-left rounded-xl py-1 pr-2 hover:bg-[#2a3942]/50"
          title="প্রোফাইল পরিবর্তন করুন"
          aria-label="প্রোফাইল পরিবর্তন করুন"
        >
          <div className="w-10 h-10 rounded-full overflow-hidden bg-[#111b21] border-2 border-[#00a884] flex items-center justify-center shrink-0">
            {myProfile.avatarUrl ? (
              <img
                src={myProfile.avatarUrl}
                alt={myProfile.nickname}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-5 h-5 text-[#8696a0]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate leading-tight">
              {myProfile.nickname}
            </div>
            <div className="text-xs text-[#00a884] font-mono truncate">
              @{myProfile.username}
            </div>
          </div>
        </button>

        {/* Clean Action Buttons: Admin Panel, Camera Scanner, My QR */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className="wa-press p-2 text-[#00a884] hover:text-white hover:bg-[#2a3942] rounded-full"
              title="অ্যাডমিন প্যানেল"
              aria-label="অ্যাডমিন প্যানেল"
            >
              <Shield className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenScanQR}
            className="wa-press p-2 text-[#aebac1] hover:text-white hover:bg-[#2a3942] rounded-full"
            title="কিউআর স্ক্যান"
            aria-label="কিউআর স্ক্যান"
          >
            <Camera className="w-5 h-5 text-[#00a884]" />
          </button>

          <button
            type="button"
            onClick={onOpenMyQR}
            className="wa-press p-2 text-[#aebac1] hover:text-white hover:bg-[#2a3942] rounded-full"
            title="আমার কিউআর কোড"
            aria-label="আমার কিউআর কোড"
          >
            <QrCode className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Search Bar */}
      <div className="p-3 bg-[#111b21] border-b border-[#222e35] shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="চ্যাট খুঁজুন বা নতুন বার্তা শুরু করুন..."
            className="w-full bg-[#202c33] rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder:text-[#8696a0] outline-none border border-transparent focus:border-[#00a884]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="wa-press absolute right-3 top-1/2 -translate-y-1/2 text-[#8696a0] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Contacts / Chat List Feed */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#222e35]">
        {filteredContacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-[#8696a0] h-64">
            <div className="w-16 h-16 rounded-full bg-[#202c33] flex items-center justify-center mb-3 text-[#00a884]">
              <MessageSquare className="w-8 h-8" />
            </div>
            <h3 className="text-base font-semibold text-white mb-1">
              {searchQuery ? 'কোনো ফ্রেন্ড পাওয়া যায়নি' : 'এখনও কোনো চ্যাট নেই'}
            </h3>
            <p className="text-xs max-w-xs mb-4">
              {searchQuery
                ? 'ইউজারনেমের বানান সঠিক আছে কিনা দেখুন'
                : 'বন্ধুর ইউজারনেম লিখে বা কিউআর কোড স্ক্যান করে চ্যাট শুরু করুন।'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="wa-press flex items-center gap-2 px-4 py-2.5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold rounded-xl shadow-md"
              >
                <UserPlus className="w-4 h-4" />
                <span>ফ্রেন্ড যুক্ত করুন</span>
              </button>
            )}
          </div>
        ) : (
          filteredContacts.map((contact) => (
            <div
              key={contact.username}
              onClick={() => onSelectContact(contact)}
              className="wa-press flex items-center justify-between p-3.5 hover:bg-[#202c33]/70 active:bg-[#2a3942] cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Contact Avatar with Green Checkmark Badge if Online */}
                <div className="relative w-12 h-12 rounded-full overflow-hidden bg-[#202c33] border border-[#2a3942] flex items-center justify-center shrink-0">
                  {contact.avatarUrl ? (
                    <img src={contact.avatarUrl} alt={contact.nickname} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-6 h-6 text-[#8696a0]" />
                  )}
                  {contact.isOnline && (
                    <div
                      className="absolute bottom-0 right-0 w-4 h-4 bg-[#00a884] rounded-full border-2 border-[#111b21] flex items-center justify-center shadow-md"
                      title="অনলাইন (Online)"
                    >
                      <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                    </div>
                  )}
                </div>

                {/* Name & Last Message */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {contact.nickname}
                    </h3>
                    <span className="text-[11px] text-[#8696a0] shrink-0 font-mono">
                      {formatTimestamp(contact.lastMessageTimestamp)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[#8696a0] truncate flex items-center gap-1">
                      {contact.lastMessage ? (
                        <>
                          <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb] inline shrink-0" />
                          <span className="truncate">{contact.lastMessage}</span>
                        </>
                      ) : (
                        <span className="text-[#00a884] font-medium">@{contact.username}</span>
                      )}
                    </p>

                    {(contact.unreadCount || 0) > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 bg-[#00a884] text-white text-[10px] font-bold rounded-full flex items-center justify-center shrink-0">
                        {contact.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Delete Contact Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setContactToDelete(contact);
                }}
                className="wa-press p-2.5 text-[#8696a0] hover:text-rose-400 active:text-rose-500 rounded-xl hover:bg-[#2a3942] ml-1.5 shrink-0"
                title="ফ্রেন্ড ডিলিট করুন"
                aria-label="ফ্রেন্ড ডিলিট"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Floating Action Button (FAB) */}
      <button
        type="button"
        onClick={() => setShowAddModal(true)}
        className="wa-press fixed bottom-6 right-6 w-14 h-14 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-2xl shadow-2xl flex items-center justify-center z-30"
        title="নতুন ফ্রেন্ড যোগ করুন"
        aria-label="নতুন চ্যাট"
      >
        <UserPlus className="w-6 h-6" />
      </button>

      {/* Add Friend Dialog */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="wa-pop w-full max-w-sm bg-[#111b21] border border-[#222e35] rounded-3xl p-6 shadow-2xl text-[#e9edef] relative">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="wa-press absolute top-4 right-4 p-2 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-white mb-1">ফ্রেন্ড যুক্ত করুন</h3>
            <p className="text-xs text-[#8696a0] mb-4">
              বন্ধুর ইউজারনেম লিখুন অথবা ক্যামেরা দিয়ে কিউআর কোড স্ক্যান করুন
            </p>

            <button
              type="button"
              onClick={() => {
                setShowAddModal(false);
                onOpenScanQR();
              }}
              className="wa-press w-full min-h-[44px] mb-4 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#202c33] hover:bg-[#2a3942] border border-[#2f3d45] rounded-xl text-white text-xs font-semibold"
            >
              <Camera className="w-4 h-4 text-[#00a884]" />
              <span>ক্যামেরা দিয়ে কিউআর স্ক্যান করুন</span>
            </button>

            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-[#8696a0] mb-1.5 font-medium">
                  বন্ধুর ইউজারনেম (@username)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#00a884] font-bold">
                    @
                  </span>
                  <input
                    type="text"
                    value={addUsernameInput}
                    onChange={(e) => setAddUsernameInput(e.target.value.toLowerCase().replace(/[@\s]/g, ''))}
                    placeholder="যেমন: sabbir, basir99"
                    maxLength={20}
                    autoFocus
                    required
                    className="w-full bg-[#202c33] border border-[#2a3942] focus:border-[#00a884] rounded-xl pl-8 pr-4 py-2.5 text-sm text-white placeholder:text-[#8696a0] outline-none font-mono"
                  />
                </div>
              </div>

              {searchUserError && (
                <div className="p-2.5 bg-rose-950/60 border border-rose-900/80 rounded-xl text-xs text-rose-300">
                  {searchUserError}
                </div>
              )}

              <button
                type="submit"
                disabled={!addUsernameInput.trim() || isSearchingUser}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 bg-[#00a884] hover:bg-[#008f6f] disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md transition-all active:scale-[0.99]"
              >
                {isSearchingUser ? (
                  <span>খোঁজা হচ্ছে...</span>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>ফ্রেন্ড লিস্টে যুক্ত করুন</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* In-App Confirmation Modal for Contact Deletion */}
      <ConfirmModal
        isOpen={Boolean(contactToDelete)}
        title="ফ্রেন্ড ডিলিট করুন"
        message={contactToDelete ? `আপনি কি "${contactToDelete.nickname}" কে ফ্রেন্ড লিস্ট থেকে ডিলিট করতে চান? তার সাথে সমস্ত চ্যাট হিস্ট্রিও মুছে যাবে।` : ''}
        confirmText="ডিলিট করুন"
        onConfirm={() => {
          if (contactToDelete) {
            onDeleteContact(contactToDelete.username);
            setContactToDelete(null);
          }
        }}
        onCancel={() => setContactToDelete(null)}
      />
    </div>
  );
};
