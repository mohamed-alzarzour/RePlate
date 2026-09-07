import { SkeletonList, Skeleton } from "@/presentation/components/ui/skeletons";

export default function Loading() {
  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32 rounded-lg" />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
           <Skeleton className="h-32 w-full rounded-2xl" />
           <Skeleton className="h-32 w-full rounded-2xl" />
           <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
        
        <div className="space-y-4">
           <Skeleton className="h-8 w-32" />
           <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                   <Skeleton className="h-12 w-12 rounded-lg" />
                   <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-1/4" />
                   </div>
                   <Skeleton className="h-8 w-24 rounded-full" />
                </div>
              ))}
           </div>
        </div>
      </div>
    </main>
  );
}
