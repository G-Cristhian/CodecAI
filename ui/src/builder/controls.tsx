import type { ComponentProps, ReactNode } from "react";
import { Label } from "../components/ui/label";

export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="field"><Label htmlFor={id}>{label}</Label>{children}</div>;
}

export function NativeSelect(props: ComponentProps<"select">) {
  return <select {...props} className="native-select" />;
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="check-line">
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
