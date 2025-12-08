'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase, getRooms, getSettings, getWaitingQueuesByRoom, Room, Queue, Settings } from '@/lib/supabase'

interface RoomWithQueue extends Room {
  currentQueue?: Queue | null
  waitingQueues: Queue[]
}

export default function DisplayPage() {
  const [rooms, setRooms] = useState<RoomWithQueue[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [time, setTime] = useState(new Date())
  const [notification, setNotification] = useState<{queue: Queue, room: RoomWithQueue} | null>(null)

  const loadData = useCallback(async () => {
    const [r, s] = await Promise.all([getRooms(), getSettings()])
    
    const roomsWithQ = await Promise.all(
      r.map(async (room) => {
        const waitingQueues = await getWaitingQueuesByRoom(room.id)
        let currentQueue = null
        if (room.current_queue_id) {
          const { data } = await supabase.from('queues').select('*').eq('id', room.current_queue_id).single()
          currentQueue = data
        }
        return { ...room, currentQueue, waitingQueues }
      })
    )
    
    setRooms(roomsWithQ)
    setSettings(s)
  }, [])

  useEffect(() => {
    loadData()
    
    const timer = setInterval(() => setTime(new Date()), 1000)
    
    const channel = supabase
      .channel('display')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'queues' }, async (payload) => {
        const q = payload.new as Queue
        if (q.status === 'called' && q.room_id) {
          // Cari room info
          const { data: room } = await supabase.from('rooms').select('*').eq('id', q.room_id).single()
          if (room) {
            setNotification({ queue: q, room: room as RoomWithQueue })
            setTimeout(() => setNotification(null), 8000)
          }
        }
        loadData()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, loadData)
      .subscribe()
    
    return () => {
      clearInterval(timer)
      supabase.removeChannel(channel)
    }
  }, [loadData])

  const activeRooms = rooms.filter(r => r.currentQueue)
  const totalWaiting = rooms.reduce((sum, r) => sum + r.waitingQueues.length, 0)

  return (
    <div className="min-h-screen bg-gradient-to-br from-church-dark via-gray-900 to-church-dark text-white">
      {/* Notification Popup */}
      {notification && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="bg-church-burgundy p-12 rounded-3xl text-center border-4 border-church-gold animate-pulse">
            <div className="text-3xl mb-4 text-church-gold">🔔 PANGGILAN</div>
            <div className="text-9xl font-bold mb-4">{notification.queue.queue_number}</div>
            <div className="text-3xl mb-2">{notification.queue.name}</div>
            <div className="text-xl text-white/70 mb-4">{notification.queue.wilayah}</div>
            <div className="bg-church-gold text-church-dark px-6 py-3 rounded-full text-xl font-bold">
              Menuju Kamar {notification.room.room_number}
              {notification.room.priest_name && ` (${notification.room.priest_name})`}
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-church-burgundy py-6 px-8 border-b-4 border-church-gold">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="text-4xl">✝</div>
            <div>
              <h1 className="text-3xl">Antrian Pengakuan Dosa</h1>
              <p className="text-church-gold/80">Sakramen Rekonsiliasi</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-4xl font-light">
              {time.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="text-church-gold/80">
              {time.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-8">
        {/* Status Bar */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2">
            {settings?.is_active ? (
              <>
                <span className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
                <span>Sedang Berlangsung</span>
              </>
            ) : (
              <>
                <span className="w-3 h-3 bg-red-500 rounded-full" />
                <span className="text-white/70">Belum Dibuka</span>
              </>
            )}
          </div>
          <div className="bg-white/10 px-4 py-2 rounded-full">
            Total {totalWaiting} orang menunggu
          </div>
        </div>

        {/* Rooms Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
          {rooms.map(room => (
            <div key={room.id} className={`bg-white/10 rounded-2xl overflow-hidden border-2 ${
              room.currentQueue?.status === 'called' ? 'border-church-gold' : 'border-white/20'
            }`}>
              {/* Room Header */}
              <div className="bg-church-sage px-4 py-3 flex items-center justify-between">
                <div>
                  <span className="font-bold text-lg">Kamar {room.room_number}</span>
                  {room.priest_name && (
                    <span className="text-white/80 ml-2">({room.priest_name})</span>
                  )}
                </div>
                <span className="bg-white/20 px-2 py-1 rounded text-sm">
                  {room.waitingQueues.length} antrian
                </span>
              </div>

              {/* Current Serving */}
              <div className="p-6">
                {room.currentQueue ? (
                  <div className="text-center">
                    <span className={`text-xs px-2 py-1 rounded ${
                      room.currentQueue.status === 'called' 
                        ? 'bg-amber-500 text-amber-900 animate-pulse' 
                        : 'bg-green-500 text-green-900'
                    }`}>
                      {room.currentQueue.status === 'called' ? 'DIPANGGIL' : 'BERLANGSUNG'}
                    </span>
                    <div className={`text-7xl font-bold my-4 ${
                      room.currentQueue.status === 'called' ? 'text-church-gold' : ''
                    }`}>
                      {room.currentQueue.queue_number}
                    </div>
                    <div className="text-xl mb-1">{room.currentQueue.name}</div>
                    <div className="text-white/60">{room.currentQueue.wilayah}</div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <div className="text-5xl text-white/20 mb-2">🚪</div>
                    <p className="text-white/50">Tersedia</p>
                  </div>
                )}
              </div>

              {/* Next in Queue */}
              {room.waitingQueues.length > 0 && (
                <div className="border-t border-white/10 px-4 py-3">
                  <p className="text-xs text-white/50 mb-2">Berikutnya:</p>
                  <div className="space-y-1">
                    {room.waitingQueues.slice(0, 3).map((q, i) => (
                      <div key={q.id} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                            i === 0 ? 'bg-church-gold text-church-dark font-bold' : 'bg-white/10'
                          }`}>
                            {q.queue_number}
                          </span>
                          <span className="truncate max-w-[120px]">{q.name}</span>
                        </div>
                        <span className="text-white/50 text-xs">~{q.estimated_time}</span>
                      </div>
                    ))}
                    {room.waitingQueues.length > 3 && (
                      <p className="text-xs text-white/30 text-center">
                        +{room.waitingQueues.length - 3} lainnya
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {rooms.length === 0 && (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">✝</div>
            <p className="text-2xl text-white/50">Belum ada kamar tersedia</p>
          </div>
        )}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 bg-black/50 py-4 text-center text-white/50">
        ✝ Silakan menunggu di dekat kamar yang Anda pilih ✝
      </footer>
    </div>
  )
}
