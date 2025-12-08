import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export interface Settings {
  id: string
  total_rooms: number
  start_time: string
  end_time: string
  auto_mode: boolean
  auto_duration: number
  is_active: boolean
}

export interface Room {
  id: string
  room_number: number
  is_active: boolean
  current_queue_id: string | null
  priest_name: string | null
}

export interface Queue {
  id: string
  queue_number: number
  name: string
  wilayah: string
  status: 'waiting' | 'called' | 'in_progress' | 'completed'
  room_id: string | null
  called_at: string | null
  completed_at: string | null
  created_at: string
  estimated_time: string | null
}

export interface RoomWithStats extends Room {
  waiting_count: number
  estimated_wait_minutes: number
  next_available_time: string
}

export async function getSettings(): Promise<Settings | null> {
  const { data } = await supabase.from('settings').select('*').single()
  return data
}

export async function updateSettings(settings: Partial<Settings>): Promise<boolean> {
  const current = await getSettings()
  if (!current) return false
  const { error } = await supabase.from('settings').update(settings).eq('id', current.id)
  return !error
}

export async function getRooms(): Promise<Room[]> {
  const { data } = await supabase.from('rooms').select('*').order('room_number')
  return data || []
}

export async function initializeRooms(count: number): Promise<void> {
  await supabase.from('rooms').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  const rooms = Array.from({ length: count }, (_, i) => ({
    room_number: i + 1,
    is_active: true,
    current_queue_id: null,
    priest_name: null
  }))
  await supabase.from('rooms').insert(rooms)
}

export async function updateRoom(roomId: string, data: Partial<Room>): Promise<boolean> {
  const { error } = await supabase.from('rooms').update(data).eq('id', roomId)
  return !error
}

export async function getWaitingQueues(): Promise<Queue[]> {
  const today = new Date().toISOString().split('T')[0]
  const { data } = await supabase
    .from('queues')
    .select('*')
    .eq('status', 'waiting')
    .gte('created_at', `${today}T00:00:00`)
    .order('queue_number')
  return data || []
}

export async function getWaitingQueuesByRoom(roomId: string): Promise<Queue[]> {
  const today = new Date().toISOString().split('T')[0]
  const { data } = await supabase
    .from('queues')
    .select('*')
    .eq('status', 'waiting')
    .eq('room_id', roomId)
    .gte('created_at', `${today}T00:00:00`)
    .order('queue_number')
  return data || []
}

export async function getTodayQueues(): Promise<Queue[]> {
  const today = new Date().toISOString().split('T')[0]
  const { data } = await supabase
    .from('queues')
    .select('*')
    .gte('created_at', `${today}T00:00:00`)
    .order('queue_number')
  return data || []
}

// Hitung statistik dan estimasi waktu untuk setiap kamar
export async function getRoomsWithStats(settings: Settings | null): Promise<RoomWithStats[]> {
  const rooms = await getRooms()
  const today = new Date().toISOString().split('T')[0]
  const durationMinutes = settings?.auto_duration || 5
  
  const roomsWithStats: RoomWithStats[] = await Promise.all(
    rooms.map(async (room) => {
      // Hitung antrian menunggu di kamar ini
      const { data: waitingQueues } = await supabase
        .from('queues')
        .select('*')
        .eq('room_id', room.id)
        .eq('status', 'waiting')
        .gte('created_at', `${today}T00:00:00`)
      
      const waitingCount = waitingQueues?.length || 0
      
      // Cek apakah ada yang sedang dilayani
      let extraMinutes = 0
      if (room.current_queue_id) {
        const { data: currentQueue } = await supabase
          .from('queues')
          .select('called_at')
          .eq('id', room.current_queue_id)
          .single()
        
        if (currentQueue?.called_at) {
          const calledAt = new Date(currentQueue.called_at)
          const elapsed = Math.floor((Date.now() - calledAt.getTime()) / 60000)
          extraMinutes = Math.max(0, durationMinutes - elapsed)
        } else {
          extraMinutes = durationMinutes
        }
      }
      
      // Total waktu tunggu = (antrian menunggu * durasi) + sisa waktu yang sedang dilayani
      const estimatedWaitMinutes = (waitingCount * durationMinutes) + extraMinutes
      
      // Kalkulasi jam perkiraan
      const now = new Date()
      const nextAvailable = new Date(now.getTime() + estimatedWaitMinutes * 60000)
      
      return {
        ...room,
        waiting_count: waitingCount,
        estimated_wait_minutes: estimatedWaitMinutes,
        next_available_time: nextAvailable.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      }
    })
  )
  
  return roomsWithStats
}

// Registrasi dengan pilih kamar
export async function registerQueue(name: string, wilayah: string, roomId: string, estimatedTime: string): Promise<Queue | null> {
  const today = new Date().toISOString().split('T')[0]
  const { data: last } = await supabase
    .from('queues')
    .select('queue_number')
    .gte('created_at', `${today}T00:00:00`)
    .order('queue_number', { ascending: false })
    .limit(1)
    .single()
  
  const nextNum = (last?.queue_number || 0) + 1
  const { data } = await supabase
    .from('queues')
    .insert({ 
      queue_number: nextNum, 
      name, 
      wilayah, 
      status: 'waiting',
      room_id: roomId,
      estimated_time: estimatedTime
    })
    .select()
    .single()
  return data
}

export async function callNextQueue(roomId: string): Promise<Queue | null> {
  // Ambil antrian menunggu KHUSUS untuk kamar ini
  const waiting = await getWaitingQueuesByRoom(roomId)
  if (!waiting.length) return null
  
  const next = waiting[0]
  const { data } = await supabase
    .from('queues')
    .update({ status: 'called', called_at: new Date().toISOString() })
    .eq('id', next.id)
    .select()
    .single()
  
  await supabase.from('rooms').update({ current_queue_id: next.id }).eq('id', roomId)
  return data
}

export async function completeQueue(queueId: string, roomId: string): Promise<boolean> {
  await supabase
    .from('queues')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', queueId)
  await supabase.from('rooms').update({ current_queue_id: null }).eq('id', roomId)
  return true
}

export async function resetQueues(): Promise<void> {
  const today = new Date().toISOString().split('T')[0]
  await supabase.from('queues').delete().gte('created_at', `${today}T00:00:00`)
  await supabase.from('rooms').update({ current_queue_id: null }).neq('id', '00000000-0000-0000-0000-000000000000')
}
