import { NextResponse } from 'next/server';
import { getHomepageData } from '@/lib/data/cached-data';

export async function GET() {
  try {
    const data = await getHomepageData();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Failed to fetch homepage data:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
