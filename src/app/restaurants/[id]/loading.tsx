import { SkeletonList, Skeleton } from "@/presentation/components/ui/skeletons";

export default function Loading() {
  return (
    <main className="min-h-screen bg-gray-50 pb-24">
      {/* Banner Skeleton */}
      <div className="relative h-[250px] md:h-[350px] bg-gray-200 animate-pulse" />
      
      <div className="container mx-auto px-4 -mt-20 relative z-10">
        <div className="bg-white rounded-3xl shadow-xl p-6 md:p-8 space-y-6">
          {/* Header Skeleton */}
          <div className="flex flex-col md:flex-row gap-6 md:items-start md:justify-between">
            <div className="space-y-4 flex-1">
               <Skeleton className="h-8 w-3/4 md:w-1/2" />
               <div className="flex gap-4">
                 <Skeleton className="h-6 w-24 rounded-full" />
                 <Skeleton className="h-6 w-24 rounded-full" />
               </div>
               <Skeleton className="h-16 w-full md:w-3/4" />
            </div>
            <div className="flex gap-4">
               <Skeleton className="h-12 w-32 rounded-xl" />
            </div>
          </div>
          
          <hr className="border-gray-100" />
          
          {/* Menu Skeleton */}
          <div className="space-y-8">
            <div className="space-y-4">
               <Skeleton className="h-8 w-48" />
               <SkeletonList count={2} />
            </div>
             <div className="space-y-4">
               <Skeleton className="h-8 w-48" />
               <SkeletonList count={4} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
