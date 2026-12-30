import {
  FieldsShape,
  HeadingShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Settings">
      <HeadingShape />
      <FieldsShape fields={1} />
      <HeadingShape />
      <FieldsShape fields={4} />
    </ScreenSkeleton>
  );
}
