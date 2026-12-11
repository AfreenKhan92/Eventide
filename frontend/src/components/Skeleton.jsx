export function SkeletonCard() {
  return (
    <div className="card overflow-hidden p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="skeleton h-14 w-14 rounded-2xl" />
        <div className="skeleton h-6 w-20 rounded-full" />
      </div>
      <div className="skeleton mt-5 h-6 w-3/4" />
      <div className="skeleton mt-3 h-4 w-1/2" />
      <div className="skeleton mt-6 h-2 w-full" />
      <div className="mt-6 flex items-center justify-between">
        <div className="skeleton h-7 w-20" />
        <div className="skeleton h-10 w-28 rounded-xl" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 6 }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

export function SkeletonRows({ count = 3 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="skeleton h-5 w-1/3" />
            <div className="skeleton h-6 w-24 rounded-full" />
          </div>
          <div className="skeleton mt-3 h-4 w-1/2" />
          <div className="skeleton mt-5 h-12 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}
