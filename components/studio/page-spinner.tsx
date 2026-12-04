export function PageSpinner() {
  return (
    <div className="flex flex-1 items-center justify-center py-32">
      <span aria-label="Loading" className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-ink border-r-transparent" />
    </div>
  );
}
