import { notFound } from "next/navigation";
import { MomentsGallery } from "./moments-gallery";

export const metadata = { title: "Court moments" };

/** Local playground for the animations in src/components/moments. Not served in production builds. */
export default function MomentsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <MomentsGallery />;
}
