import React from 'react';
import { SocialPlatform } from '../types/pos';

export interface SocialPlatformMeta {
  id: SocialPlatform;
  labelAr: string;
  labelEn: string;
  placeholderAr: string;
  placeholderEn: string;
  bgClass: string;
  textClass: string;
}

export const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    id: 'whatsapp',
    labelAr: 'واتساب',
    labelEn: 'WhatsApp',
    placeholderAr: 'رقم الهاتف أو رابط واتساب (مثال: 96890000000)',
    placeholderEn: 'Phone number or wa.me link (e.g. 96890000000)',
    bgClass: 'bg-[#25D366]',
    textClass: 'text-white',
  },
  {
    id: 'instagram',
    labelAr: 'إنستغرام',
    labelEn: 'Instagram',
    placeholderAr: 'اسم الحساب أو الرابط (مثال: @mycafe)',
    placeholderEn: 'Username or URL (e.g. @mycafe)',
    bgClass: 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]',
    textClass: 'text-white',
  },
  {
    id: 'snapchat',
    labelAr: 'سناب شات',
    labelEn: 'Snapchat',
    placeholderAr: 'اسم المستخدم أو الرابط (مثال: mycafe)',
    placeholderEn: 'Username or URL (e.g. mycafe)',
    bgClass: 'bg-[#FFFC00]',
    textClass: 'text-slate-950',
  },
  {
    id: 'tiktok',
    labelAr: 'تيك توك',
    labelEn: 'TikTok',
    placeholderAr: 'اسم الحساب أو الرابط (مثال: @mycafe)',
    placeholderEn: 'Username or URL (e.g. @mycafe)',
    bgClass: 'bg-slate-950 dark:bg-slate-800',
    textClass: 'text-white',
  },
  {
    id: 'telegram',
    labelAr: 'تيليجرام',
    labelEn: 'Telegram',
    placeholderAr: 'اسم المستخدم أو الرابط (مثال: @mycafe)',
    placeholderEn: 'Username or URL (e.g. @mycafe)',
    bgClass: 'bg-[#229ED9]',
    textClass: 'text-white',
  },
  {
    id: 'youtube',
    labelAr: 'يوتيوب',
    labelEn: 'YouTube',
    placeholderAr: 'رابط القناة أو اسمها (مثال: @mycafe)',
    placeholderEn: 'Channel URL or handle (e.g. @mycafe)',
    bgClass: 'bg-[#FF0000]',
    textClass: 'text-white',
  },
  {
    id: 'email',
    labelAr: 'الإيميل',
    labelEn: 'Email',
    placeholderAr: 'البريد الإلكتروني (مثال: info@mycafe.com)',
    placeholderEn: 'Email address (e.g. info@mycafe.com)',
    bgClass: 'bg-slate-800 dark:bg-slate-700',
    textClass: 'text-white',
  },
];

export const SocialBrandIcon: React.FC<{ platform: SocialPlatform; className?: string }> = ({
  platform,
  className = 'w-5 h-5',
}) => {
  switch (platform) {
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.67-1.38 1.29-1.91 1.37-.49.07-1.11.1-1.79-.11-.41-.13-.94-.31-1.62-.6-2.85-1.23-4.71-4.1-4.85-4.29-.14-.19-1.16-1.54-1.16-2.94 0-1.4.73-2.09.99-2.37.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.41-.07.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.37-.43.5-.14.14-.29.3-.12.58.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.41.29.14.45.12.62-.07.17-.19.71-.83.9-1.12.19-.29.38-.24.64-.14.26.1 1.66.78 1.95.92.29.14.48.21.55.33.07.12.07.69-.17 1.36z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M11.944 2A10 10 0 0 0 2 12a10 10 0 0 0 10 10 10 10 0 0 0 10-10A10 10 0 0 0 12 2zm4.63 6.8l-1.52 7.16c-.11.51-.41.64-.84.4l-2.32-1.71-1.12 1.08c-.12.12-.23.23-.47.23l.17-2.36 4.3-3.89c.19-.17-.04-.26-.29-.09l-5.32 3.35-2.29-.72c-.5-.15-.51-.5.1-.74l8.96-3.45c.41-.15.78.1.64.74z" />
        </svg>
      );
    case 'snapchat':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5c-2.96 0-4.96 2.13-4.96 5.21 0 .58.07 1.29.14 1.96l.03.24c-.33.1-.71.09-1.08-.03-.27-.09-.56-.07-.78.08-.23.16-.36.41-.34.69.03.4.37.73.92.91.19.06.42.13.62.23.09.04.12.13.09.25-.29.96-1.07 2.09-2.23 2.59-.35.15-.56.45-.52.78.04.34.33.63.77.77.31.1.7.19 1.15.27.08.19.17.43.26.64.08.2.28.34.51.34.12 0 .25-.02.41-.04.46-.06 1.04-.14 1.72.07.7.22 1.25.67 1.76 1.09.61.5 1.24 1.01 2.29 1.01s1.68-.51 2.29-1.01c.51-.42 1.06-.87 1.76-1.09.68-.21 1.26-.13 1.72-.07.16.02.29.04.41.04.23 0 .43-.14.51-.34.09-.21.18-.45.26-.64.45-.08.84-.17 1.15-.27.44-.14.73-.43.77-.77.04-.33-.17-.63-.52-.78-1.16-.5-1.94-1.63-2.23-2.59-.03-.12 0-.21.09-.25.2-.1.43-.17.62-.23.55-.18.89-.51.92-.91.02-.28-.11-.53-.34-.69-.22-.15-.51-.17-.78-.08-.37.12-.75.13-1.08.03l.03-.24c.07-.67.14-1.38.14-1.96 0-3.08-2-5.21-4.96-5.21z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2zm-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6zm9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25zM12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5.8 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.84-.1z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'email':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      );
  }
};
