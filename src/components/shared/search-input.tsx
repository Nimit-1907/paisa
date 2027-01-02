import { Search } from "@/components/icons";
import { Input } from "@/components/ui/input";

/** A field that narrows a list, or looks for words: a glass, then the text. */
export function SearchInput(
  props: Omit<React.ComponentProps<typeof Input>, "className">,
) {
  return (
    <div className="relative">
      <Search
        className="text-text-secondary pointer-events-none absolute inset-y-0 left-3 my-auto size-4"
        aria-hidden="true"
      />
      <Input {...props} className="pl-9" />
    </div>
  );
}
