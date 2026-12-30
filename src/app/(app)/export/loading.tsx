import {
  BlocksShape,
  FieldsShape,
  HeadingShape,
  HeroShape,
  WordsShape,
  ScreenSkeleton,
} from "@/components/layout/list-screen-skeleton";

export default function Loading() {
  return (
    <ScreenSkeleton title="Export">
      <HeroShape />
      <HeadingShape />
      <BlocksShape count={2} className="rounded-card h-34" />
      <FieldsShape fields={2} />
      <BlocksShape />
      <HeadingShape />
      <WordsShape lines={4} />
    </ScreenSkeleton>
  );
}
