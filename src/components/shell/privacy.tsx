"use client";

import { Eye, EyeOff } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";

const Privacy = createContext({ hidden: false, toggle: () => {} });

/** Remembered on this device only: it is about who can see this screen. */
export function PrivacyArea(props: { initial: boolean; children: React.ReactNode }) {
  const [hidden, setHidden] = useState(props.initial);
  const toggle = () => {
    document.cookie = `private=${hidden ? "0" : "1"}; path=/; max-age=31536000; samesite=lax`;
    setHidden(!hidden);
  };
  return (
    <Privacy value={{ hidden, toggle }}>
      <div data-private={hidden || undefined}>{props.children}</div>
    </Privacy>
  );
}

export function PrivacyToggle() {
  const { hidden, toggle } = useContext(Privacy);
  const Icon = hidden ? EyeOff : Eye;
  return (
    <Button
      variant="ghost"
      className="px-3"
      aria-label="Privacy mode"
      title="Hide amounts"
      aria-pressed={hidden}
      onClick={toggle}
    >
      <Icon aria-hidden className="size-5" />
    </Button>
  );
}
