import {
  FieldsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton
      title="To review"
      back={{ href: "/records", label: "Activity" }}
    >
      <FieldsShape fields={2} />
      <FieldsShape fields={2} />
    </ScreenSkeleton>
  );
}
