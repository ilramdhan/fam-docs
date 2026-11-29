import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, twoFactorClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import type { Auth } from "@/server/auth";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields<Auth>(),
    twoFactorClient({
      onTwoFactorRedirect() {
        const seg = window.location.pathname.split("/")[1];
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- plugin callback, no router here
        window.location.href = `/${hasLocale(routing.locales, seg) ? seg : routing.defaultLocale}/two-factor`;
      },
    }),
    passkeyClient(),
  ],
});
