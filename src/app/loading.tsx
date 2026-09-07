import { SkeletonList } from "@/presentation/components/ui/skeletons";

export default function Loading() {
  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Skeleton */}
      <div className="h-[400px] w-full bg-gray-200 animate-pulse bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 opacity-80" />
      
      <div className="container mx-auto px-4 py-8 space-y-12">
        {/* Categories Skeleton */}
        <div className="space-y-4">
          <div className="h-8 w-48 bg-gray-200 rounded animate-pulse" />
          <div className="flex gap-4 overflow-hidden">
             {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 w-32 bg-gray-200 rounded-full animate-pulse flex-shrink-0" />
             ))}
          </div>
        </div>

        {/* Popular Skeleton */}
        <div className="space-y-4">
          <div className="h-8 w-48 bg-gray-200 rounded animate-pulse" />
          <SkeletonList count={4} />
        </div>
        
        {/* All Restaurants Skeleton */}
        <div className="space-y-4">
           <div className="h-8 w-48 bg-gray-200 rounded animate-pulse" />
           <SkeletonList count={8} />
        </div>
      </div>
    </main>
  );
}
