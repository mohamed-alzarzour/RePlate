import { SkeletonList, Skeleton } from "@/presentation/components/ui/skeletons";

export default function Loading() {
  return (
    <main className="min-h-screen bg-[#FFF5F0]">
      <div className="h-[300px] w-full bg-orange-100 animate-pulse" />
      
      <div className="container mx-auto px-4 -mt-20 relative z-10 pb-12">
         <div className="flex flex-col gap-8">
             <div className="bg-white p-6 rounded-3xl shadow-lg space-y-4">
                <Skeleton className="h-8 w-48" />
                <SkeletonList count={4} />
             </div>
             
             <div className="space-y-4">
                 <Skeleton className="h-8 w-32" />
                 <SkeletonList count={8} />
             </div>
         </div>
      </div>
    </main>
  );
}
