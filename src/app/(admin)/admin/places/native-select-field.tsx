import { NativeSelect } from "@/components/ui/native-select";

/** A labelled choice for a GET filter form. NativeSelect keeps a native
 *  <select> carrying `name`, so the form still submits without script. */
export function NativeSelectField({
  name,
  label,
  defaultValue,
  options,
}: {
  name: string;
  label: string;
  defaultValue: string;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="min-w-48">
      <NativeSelect
        name={name}
        label={label}
        defaultValue={defaultValue}
        options={options}
      />
    </div>
  );
}
