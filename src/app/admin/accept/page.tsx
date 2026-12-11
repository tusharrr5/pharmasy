import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getDictionary } from "@/lib/i18n";
import { acceptInvite } from "./actions";

export const metadata: Metadata = { title: "Set up account", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function AcceptPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { t } = await getDictionary();
  const A = t.admin.account;
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <Card>
        <CardHeader><h1 className="text-xl font-semibold">{A.acceptTitle}</h1></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm">{A.acceptBody}</p>
          <ActionForm action={acceptInvite}>
            <input type="hidden" name="token_hash" value={sp.token_hash ?? ""} />
            <input type="hidden" name="type" value={sp.type === "recovery" ? "recovery" : "invite"} />
            <SubmitButton pendingLabel={t.common.loading}>{A.acceptButton}</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </main>
  );
}
