interface DescriptionListProps {
  entries: { label: string; value: string }[];
}

export function DescriptionList({ entries }: DescriptionListProps) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
      {entries.map(({ label, value }) => (
        // An item may have a field called like one of ours, for example "Motivo".
        <div key={label + value} className="contents">
          <dt className="max-w-40 text-muted-foreground wrap-anywhere">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
