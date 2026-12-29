import type { Metadata } from "next";
import { signOut } from "@/modules/auth/actions";
import { can } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { listStages } from "@/modules/pipeline/service";
import { pushPublicKey } from "@/modules/notify/push";
import { getSettings } from "@/modules/settings/service";
import { Button } from "@/ui/Button";
import { Card, CardHeader, PageHeader } from "@/ui/Page";
import { AlertsSwitch } from "./AlertsSwitch";
import { BusinessForm, MyPasswordForm } from "./SettingsForms";
import { StageEditor } from "./StageEditor";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const admin = can(viewer, "settings.manage");
  const [settings, stages] = admin ? await Promise.all([getSettings(), listStages()]) : [null, null];

  return (
    <>
      <PageHeader title="Settings" description={admin ? "Everything that controls how the CRM works." : undefined} />
      <div className="grid max-w-3xl gap-6">
        <Card>
          <CardHeader
            title="My account"
            actions={
              <form action={signOut}>
                <Button type="submit" size="sm" variant="secondary">
                  Sign out
                </Button>
              </form>
            }
          />
          <div className="p-5">
            <p className="mb-4 text-sm text-muted">
              Signed in as {viewer.name} ({viewer.email})
            </p>
            <MyPasswordForm />
          </div>
        </Card>

        <Card>
          <CardHeader title="Alerts" />
          <div className="p-5">
            <AlertsSwitch pushKey={pushPublicKey()} />
          </div>
        </Card>

        {settings && (
          <Card>
            <CardHeader title="Business" />
            <div className="p-5">
              <BusinessForm settings={settings} />
            </div>
          </Card>
        )}

        {stages && (
          <Card>
            <CardHeader title="Lead board stages" />
            <div className="p-5">
              <p className="mb-4 text-sm text-muted">
                The columns on the Leads tab, left to right. Stages marked “used by the CRM” move leads on their own
                (payments land in Partially Paid or Paid; Complete Job is on Installed), so they can be renamed but not
                deleted.
              </p>
              <StageEditor stages={stages} />
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
