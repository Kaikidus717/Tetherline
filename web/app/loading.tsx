export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-4 px-4 py-6 sm:px-8" aria-busy="true">
      <div className="h-8 w-48 bg-surface" />
      <div className="h-64 border border-line bg-surface" />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-20 border border-line bg-surface" />
        <div className="h-20 border border-line bg-surface" />
        <div className="h-20 border border-line bg-surface" />
      </div>
    </div>
  );
}
