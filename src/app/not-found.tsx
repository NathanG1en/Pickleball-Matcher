import { RouteStatusPage } from "@/components/errors/route-status-page";

export default function NotFound() {
  return (
    <RouteStatusPage
      mascotPose="confused"
      title="Page not found"
      description="This page doesn't exist, or the link is out of date."
    />
  );
}
