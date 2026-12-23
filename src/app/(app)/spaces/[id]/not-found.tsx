import { PageHeader } from "@/components/layout/page-header";

/** The same page for a space that never existed and one the visitor isn't in, so links can't be used to probe. */
export default function SpaceNotFound() {
  return (
    <PageHeader
      title="Space not found"
      description="The link may be wrong, or you’re not a member of this space any more. Ask its owner if you should be."
    />
  );
}
