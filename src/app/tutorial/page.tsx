import { redirect } from "next/navigation";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { TutorialSandbox } from "@/components/onboarding/tutorial-sandbox";

export default async function TutorialPage() {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    redirect("/player-login?next=%2Ftutorial");
  }
  return <TutorialSandbox />;
}
