import { LanguageSwitch } from "@/shared/i18n/language-switch";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      {children}
      <div className="absolute right-3 top-2 sm:right-6">
        <LanguageSwitch />
      </div>
    </div>
  );
}
