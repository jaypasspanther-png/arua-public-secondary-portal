import React, { useEffect, useMemo, useState } from 'react';
import { Megaphone, Search, Send } from 'lucide-react';
import type { FacultyMessage, SchoolProfile, Teacher } from '../types.ts';
import { TeacherAvatar } from './SchoolCrest.tsx';

interface FacultyMessagingViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  messages: FacultyMessage[];
  activeThreadId: string;
  onSelectThread: (threadId: string) => void;
  onSendMessage: (payload: {
    threadId: string;
    body: string;
    contextLabel?: string;
    senderRole?: 'dos' | 'teacher';
    senderName?: string;
  }) => Promise<void>;
  onMarkThreadRead: (threadId: string) => Promise<void>;
}

const CONTEXT_OPTIONS = [
  'General Supervision',
  'Observation Follow-Up',
  'Syllabus Pacing',
  'Remedial Clinic',
  'Scheme of Work',
];

export const FacultyMessagingView: React.FC<FacultyMessagingViewProps> = ({
  profile,
  teachers,
  messages,
  activeThreadId,
  onSelectThread,
  onSendMessage,
  onMarkThreadRead,
}) => {
  const [search, setSearch] = useState('');
  const [body, setBody] = useState('');
  const [contextLabel, setContextLabel] = useState(CONTEXT_OPTIONS[0]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const hasUnread = messages.some((m) => m.threadId === activeThreadId && !m.read);
    if (hasUnread) {
      onMarkThreadRead(activeThreadId);
    }
  }, [activeThreadId, messages, onMarkThreadRead]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.subjects.some((s) => s.toLowerCase().includes(q))
    );
  }, [teachers, search]);

  const threadMessages = useMemo(
    () => messages.filter((m) => m.threadId === activeThreadId),
    [messages, activeThreadId]
  );

  const selectedTeacher = teachers.find((t) => t.id === activeThreadId);

  const getThreadPreview = (threadId: string) => {
    const thread = messages.filter((m) => m.threadId === threadId);
    const last = thread[thread.length - 1];
    const unreadCount = thread.filter((m) => !m.read).length;
    return { last, unreadCount };
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      await onSendMessage({
        threadId: activeThreadId,
        body: body.trim(),
        contextLabel: activeThreadId === 'broadcast' ? 'All Faculty Announcement' : contextLabel,
        senderRole: 'dos',
        senderName: `${profile.directorName} (DOS)`,
      });
      setBody('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-school-blue">
          Direct Faculty Messaging & Announcements
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Direct two-way supervision channels with teachers and school-wide staff briefings.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
        {/* Left Thread Directory */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find faculty member..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            <button
              type="button"
              onClick={() => onSelectThread('broadcast')}
              className={`w-full text-left p-4 flex items-start gap-3 transition-colors cursor-pointer ${
                activeThreadId === 'broadcast' ? 'bg-school-blue text-white' : 'hover:bg-slate-50'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  activeThreadId === 'broadcast'
                    ? 'bg-school-red text-white'
                    : 'bg-school-red/10 text-school-red'
                }`}
              >
                <Megaphone className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold truncate">All Faculty Broadcast</p>
                </div>
                <p
                  className={`text-xs mt-0.5 truncate ${
                    activeThreadId === 'broadcast' ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {getThreadPreview('broadcast').last?.body ?? 'School-wide staff notices'}
                </p>
              </div>
            </button>

            {filteredTeachers.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Add teachers manually in Teacher Monitoring to message individual staff members.
              </div>
            )}

            {filteredTeachers.map((t) => {
              const { last, unreadCount } = getThreadPreview(t.id);
              const active = activeThreadId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectThread(t.id)}
                  className={`w-full text-left p-4 flex items-start gap-3 transition-colors cursor-pointer ${
                    active ? 'bg-school-blue text-white' : 'hover:bg-slate-50'
                  }`}
                >
                  <TeacherAvatar name={t.name} avatarUrl={t.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">{t.name}</p>
                      {unreadCount > 0 && (
                        <span
                          className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                            active ? 'text-school-gold' : 'text-school-red'
                          }`}
                        >
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs truncate ${
                        active ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {t.department} · {t.subjects[0]}
                    </p>
                    {last && (
                      <p
                        className={`text-xs mt-1 truncate ${
                          active ? 'text-blue-50' : 'text-slate-600'
                        }`}
                      >
                        {last.body}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Conversation Thread */}
        <div className="lg:col-span-8 flex flex-col bg-slate-50/40">
          <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
            {activeThreadId === 'broadcast' ? (
              <div>
                <h2 className="text-base font-semibold text-school-blue">
                  All Faculty Official Broadcast Channel
                </h2>
                <p className="text-xs text-slate-500">
                  Delivered to all {teachers.length} enrolled teaching staff at {profile.shortName}
                </p>
              </div>
            ) : selectedTeacher ? (
              <div className="flex items-center gap-3">
                <TeacherAvatar
                  name={selectedTeacher.name}
                  avatarUrl={selectedTeacher.avatarUrl}
                  size="md"
                />
                <div>
                  <h2 className="text-base font-semibold text-school-blue">
                    {selectedTeacher.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedTeacher.title} · {selectedTeacher.subjects.join(', ')} {selectedTeacher.phone ? `· ${selectedTeacher.phone}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <h2 className="text-base font-semibold text-school-blue">Select a Channel</h2>
              </div>
            )}
          </div>

          <div className="flex-1 p-6 space-y-4 overflow-y-auto max-h-[420px]">
            {threadMessages.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-500">
                No messages in this thread yet. Send a supervision note or announcement below.
              </div>
            ) : (
              threadMessages.map((msg) => {
                const isDos = msg.senderRole === 'dos';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isDos ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-xl rounded-xl px-4 py-3 text-sm ${
                        isDos
                          ? 'bg-school-blue text-white'
                          : 'bg-white border border-slate-200 text-school-blue'
                      }`}
                    >
                      {msg.contextLabel && (
                        <p
                          className={`text-xs font-medium mb-1 ${
                            isDos ? 'text-school-gold' : 'text-school-red'
                          }`}
                        >
                          {msg.contextLabel}
                        </p>
                      )}
                      <p className="leading-relaxed">{msg.body}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {msg.senderName} ·{' '}
                      {new Date(msg.timestamp).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleSend} className="p-4 bg-white border-t border-slate-200 space-y-3">
            {activeThreadId !== 'broadcast' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Topic Tag:</span>
                <select
                  value={contextLabel}
                  onChange={(e) => setContextLabel(e.target.value)}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-white text-school-blue"
                >
                  {CONTEXT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-end gap-3">
              <textarea
                rows={2}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  activeThreadId === 'broadcast'
                    ? 'Write an official academic announcement for all faculty...'
                    : `Write a direct message to ${selectedTeacher?.name ?? 'faculty'}...`
                }
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-school-blue resize-none"
              />
              <button
                type="submit"
                disabled={sending || !body.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {sending ? 'Sending...' : 'Send'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
