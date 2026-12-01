export function CustomerLeadsTableSkeleton() {
  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs animate-pulse">
      {/* Table Header */}
      <div className="bg-[#F8FAFC] border-b border-slate-200/80 px-6 py-4 flex items-center justify-between">
        <div className="h-3.5 w-32 bg-slate-200 rounded" />
        <div className="h-3.5 w-44 bg-slate-200 rounded hidden md:block" />
        <div className="h-3.5 w-20 bg-slate-200 rounded" />
        <div className="h-3.5 w-16 bg-slate-200 rounded" />
      </div>

      {/* Table Rows */}
      <div className="divide-y divide-slate-100">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="px-6 py-4 flex items-center justify-between">
            {/* Customer */}
            <div className="flex items-start space-x-3 w-72">
              <div className="h-10 w-10 rounded-full bg-slate-200 shrink-0 mt-0.5" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="h-3 w-28 bg-slate-100 rounded" />
                <div className="flex gap-2 pt-1">
                  <div className="h-5 w-28 bg-slate-100 rounded-lg" />
                  <div className="h-5 w-24 bg-slate-100 rounded-lg" />
                </div>
              </div>
            </div>

            {/* Message */}
            <div className="hidden md:block flex-1 max-w-md px-6 space-y-1">
              <div className="h-3 w-full bg-slate-100 rounded" />
              <div className="h-3 w-3/4 bg-slate-100 rounded" />
            </div>

            {/* Status */}
            <div className="w-24">
              <div className="h-6 w-20 bg-slate-100 rounded-full" />
            </div>

            {/* Actions */}
            <div className="flex items-center space-x-2">
              <div className="h-7 w-20 bg-slate-100 rounded-lg" />
              <div className="h-7 w-16 bg-slate-100 rounded-lg" />
            </div>
          </div>
        ))}
      </div>

      {/* Table Footer */}
      <div className="px-6 py-3.5 bg-[#F8FAFC] border-t border-slate-200/80 flex items-center justify-between">
        <div className="h-4 w-36 bg-slate-200 rounded" />
        <div className="flex items-center space-x-2">
          <div className="h-7 w-16 bg-slate-200 rounded-lg" />
          <div className="h-7 w-16 bg-slate-200 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function CustomerLeadsSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      {/* 1. PAGE HEADER SKELETON */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 bg-slate-200 rounded-md" />
          <div className="h-3.5 w-72 bg-slate-100 rounded-md" />
        </div>
        <div className="h-9 w-24 bg-slate-200 rounded-xl" />
      </div>

      {/* 2. KPI ROW SKELETON */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-white border border-slate-200/80 rounded-2xl p-5 flex items-center space-x-4 shadow-xs"
          >
            <div className="w-12 h-12 rounded-xl bg-slate-200 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-6 w-12 bg-slate-200 rounded" />
              <div className="h-3 w-20 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* 3. FILTER & SEARCH CONTROLS SKELETON */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-9 bg-slate-100 rounded-xl" />
          <div className="h-9 bg-slate-100 rounded-xl" />
          <div className="h-9 bg-slate-100 rounded-xl" />
        </div>
      </div>

      {/* 4. LEADS TABLE SKELETON */}
      <CustomerLeadsTableSkeleton />
    </div>
  );
}
