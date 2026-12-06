import React, { useMemo, useState } from 'react';
import { Check, RefreshCw, Send, SlidersHorizontal } from 'lucide-react';
import type { FeedbackDispatch, FeedbackRule } from '../types.ts';

interface AutomatedFeedbackViewProps {
  rules: FeedbackRule[];
  dispatches: FeedbackDispatch[];
  onRunScan: () => Promise<number>;
  onUpdateRule: (id: string, patch: Partial<FeedbackRule>) => Promise<void>;
  onSendDispatch: (id: string, message?: string) => Promise<void>;
  onAcknowledgeDispatch: (id: string) => Promise<void>;
}

export const AutomatedFeedbackView: React.FC<AutomatedFeedbackViewProps> = ({
  rules,
  dispatches,
  onRunScan,
  onUpdateRule,
  onSendDispatch,
  onAcknowledgeDispatch,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Queued' | 'Sent' | 'Acknowledged'>('All');
  const [scanning, setScanning] = useState(false);
  const [scanBanner, setScanBanner] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftMessage, setDraftMessage] = useState('');

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return dispatches;
    return dispatches.filter((d) => d.status === statusFilter);
  }, [dispatches, statusFilter]);

  const handleScan = async () => {
    setScanning(true);
    setScanBanner(null);
    try {
      const count = await onRunScan();
      setScanBanner(
        count > 0
          ? `Evaluation complete: ${count} new feedback recommendation${count === 1 ? '' : 's'} generated from live records.`
          : 'Evaluation complete: all active supervision thresholds are already accounted for.'
      );
    } finally {
      setScanning(false);
    }
  };

  const startEdit = (item: FeedbackDispatch) => {
    setEditingId(item.id);
    setDraftMessage(item.message);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-school-blue">
            Automated Pedagogical Feedback System
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Automatically detects syllabus lag, observation gaps, or assessment dips and delivers structured coaching directly to faculty.
          </p>
        </div>

        <button
          type="button"
          onClick={handleScan}
          disabled={scanning}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Evaluating Records...' : 'Run School-Wide Feedback Scan'}
        </button>
      </div>

      {scanBanner && (
        <div className="rounded-lg border border-school-blue/20 bg-white px-4 py-3 text-sm text-school-blue">
          {scanBanner}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="xl:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-school-blue">
              Generated Feedback Queue & Delivery Log
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['All', 'Queued', 'Sent', 'Acknowledged'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-school-blue shadow-sm'
                      : 'text-slate-600 hover:text-school-blue'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No automated feedback entries under "{statusFilter}".
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {item.ruleName} · {item.department} · {new Date(item.createdAt).toLocaleDateString()}
                        </p>
                        <h3 className="text-base font-semibold text-school-blue mt-0.5">
                          {item.teacherName}
                        </h3>
                        <p className="text-xs font-medium text-school-red mt-0.5 tabular-nums">
                          Trigger: {item.triggerReason}
                        </p>
                      </div>

                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                          item.status === 'Queued'
                            ? 'text-amber-700'
                            : item.status === 'Sent'
                              ? 'text-school-blue'
                              : 'text-emerald-700'
                        }`}
                      >
                        Status: {item.status}
                      </span>
                    </div>

                    {isEditing ? (
                      <textarea
                        rows={3}
                        value={draftMessage}
                        onChange={(e) => setDraftMessage(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 focus:outline-none focus:border-school-blue"
                      />
                    ) : (
                      <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-lg p-3.5 border border-slate-100">
                        {item.message}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {item.status === 'Queued' && (
                        <>
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onSendDispatch(item.id, draftMessage);
                                setEditingId(null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-school-red text-white text-xs font-medium cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Save & Dispatch to Faculty Inbox
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Customize Note
                              </button>
                              <button
                                type="button"
                                onClick={() => onSendDispatch(item.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs font-medium cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Dispatch to Teacher
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {item.status === 'Sent' && (
                        <button
                          type="button"
                          onClick={() => onAcknowledgeDispatch(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-medium cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark Teacher Acknowledged
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <SlidersHorizontal className="w-4 h-4 text-school-blue" />
            <h2 className="text-sm font-semibold text-school-blue">
              Automated Supervision Rules
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {rules.map((rule) => (
              <div key={rule.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-school-blue">{rule.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{rule.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateRule(rule.id, { active: !rule.active })}
                    className={`px-2.5 py-1 rounded text-xs font-medium shrink-0 cursor-pointer ${
                      rule.active
                        ? 'bg-school-blue text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {rule.active ? 'Active' : 'Paused'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs">
                  <label className="text-slate-600 flex items-center gap-2">
                    <span>Threshold:</span>
                    <input
                      type="number"
                      value={rule.threshold}
                      onChange={(e) => onUpdateRule(rule.id, { threshold: Number(e.target.value) })}
                      className="w-16 px-2 py-1 rounded border border-slate-200 font-mono text-right text-school-blue"
                    />
                    <span>%</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.autoSend}
                      onChange={(e) => onUpdateRule(rule.id, { autoSend: e.target.checked })}
                      className="accent-school-red"
                    />
                    <span>Auto-send</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
