import React, { useState } from 'react';
import type { SchoolProfile } from '../types.ts';

export const SCHOOL_BADGE_SRC = '/assets/aistudio/IMG_0933f519-73bc-4c4a-9892-352c2734ce75_e0ad3f33.jpg';

interface SchoolBadgeProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const SchoolBadgeImage: React.FC<SchoolBadgeProps> = ({ size = 'md', className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 p-0.5'
      : size === 'xl'
        ? 'w-32 h-32 sm:w-36 sm:h-36 p-1.5'
        : size === 'lg'
          ? 'w-24 h-24 sm:w-28 sm:h-28 p-1'
          : 'w-14 h-14 p-1';

  if (imgFailed) {
    return (
      <div
        className={`${dims} rounded-xl bg-white flex items-center justify-center border border-school-blue/20 shrink-0 ${className}`}
        aria-label="Arua Public Secondary School Badge"
      >
        <SchoolCrestSvg className="w-full h-full" />
      </div>
    );
  }

  return (
    <div
      className={`${dims} rounded-xl overflow-hidden bg-white border border-school-blue/20 shrink-0 flex items-center justify-center ${className}`}
    >
      <img
        src={SCHOOL_BADGE_SRC}
        alt="Arua Public Secondary School Official Badge — Determined to Succeed"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
};

export const SchoolCrestSvg: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 120 132" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    {/* Outer Royal Blue shield matching official badge */}
    <path
      d="M16 10H104V72C104 97 83 113 60 122C37 113 16 97 16 72V10Z"
      fill="#0B36B5"
      stroke="#071F5E"
      strokeWidth="2.5"
    />
    {/* Inner Yellow/Gold field */}
    <path
      d="M32 24H88V68C88 85 75 97 60 104C45 97 32 85 32 68V24Z"
      fill="#FACC15"
      stroke="#CA8A04"
      strokeWidth="1.5"
    />
    {/* White Medallion with Red Ring */}
    <circle cx="60" cy="68" r="24" fill="#FFFFFF" stroke="#C81E1E" strokeWidth="2.5" />
    {/* Open Book & Quill motif in Crimson Red */}
    <path
      d="M42 64L59 58L78 64L60 72L42 64Z"
      fill="#FFFFFF"
      stroke="#C81E1E"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M42 64V78L60 86L78 78V64"
      fill="none"
      stroke="#C81E1E"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <line x1="60" y1="72" x2="60" y2="86" stroke="#C81E1E" strokeWidth="2" />
    <path d="M51 57L73 51L68 58L55 60Z" fill="none" stroke="#C81E1E" strokeWidth="1.8" strokeLinejoin="round" />
    {/* Bottom Motto Ribbon in White with Red border */}
    <path
      d="M12 104C38 118 82 118 108 104V116C82 128 38 128 12 116V104Z"
      fill="#FFFFFF"
      stroke="#C81E1E"
      strokeWidth="2"
    />
  </svg>
);

interface CrestMottoBannerProps {
  profile: SchoolProfile;
  documentTitle: string;
  documentSubtitle: string;
  compact?: boolean;
}

export const SchoolCrestMottoBanner: React.FC<CrestMottoBannerProps> = ({
  profile,
  documentTitle,
  documentSubtitle,
  compact = false,
}) => {
  return (
    <div className="relative overflow-hidden rounded-xl border border-school-blue/25 bg-school-blue text-white">
      {/* Official school tricolor stripe: Blue · Gold · Red */}
      <div className="h-1.5 w-full bg-gradient-to-r from-school-red via-school-gold to-school-red" />
      <div className={compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-5">
            <div className="flex items-center gap-3 shrink-0">
              <SchoolBadgeImage size={compact ? 'md' : 'lg'} />
              <div className="hidden sm:flex w-16 h-16 rounded-xl bg-school-blue-deep/80 border border-school-gold/60 items-center justify-center p-1">
                <SchoolCrestSvg className="w-full h-full" />
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-school-gold">
                {profile.name} · Est. {profile.founded}
              </p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
                {documentTitle}
              </h2>
              <p className="mt-1 text-sm text-blue-100">
                {documentSubtitle}
              </p>
            </div>
          </div>

          <div className="lg:text-right border-t lg:border-t-0 lg:border-l border-white/20 pt-4 lg:pt-0 lg:pl-6 shrink-0">
            <p className="text-xs text-blue-100">Official School Motto</p>
            <p className="mt-0.5 font-display text-base sm:text-lg font-semibold text-school-gold italic">
              “{profile.motto}”
            </p>
            <p className="mt-1 text-xs text-blue-100 tabular-nums">
              {profile.currentTerm} · Week {profile.currentWeek}
            </p>
          </div>
        </div>

        {!compact && (
          <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-blue-100">
            <div>
              <p className="font-semibold text-school-gold">School Vision</p>
              <p className="mt-1 leading-relaxed">{profile.vision}</p>
            </div>
            <div>
              <p className="font-semibold text-school-gold">School Mission</p>
              <p className="mt-1 leading-relaxed">{profile.mission}</p>
            </div>
            <div>
              <p className="font-semibold text-school-gold">Location & Registry</p>
              <p className="mt-1 leading-relaxed">
                {profile.location} · {profile.poBox}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface TeacherAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md';
}

export const TeacherAvatar: React.FC<TeacherAvatarProps> = ({ name, avatarUrl, size = 'sm' }) => {
  const [failed, setFailed] = useState(false);
  const initials = name
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.)\s+/i, '')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const dims = size === 'md' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs';

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} rounded-lg object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-lg bg-school-blue text-white font-semibold flex items-center justify-center shrink-0 border border-school-blue/20`}
      aria-hidden="true"
    >
      {initials || 'TR'}
    </div>
  );
};
