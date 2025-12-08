'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase, getRooms, getSettings, getWaitingQueuesByRoom, callNextQueue, completeQueue, Room, Queue, Settings } from '@/lib/supabase'
import Link from 'next/link'

interface RoomWithQueue extends Room {
  currentQueue?: Queue | null
  waitingQueues: Queue[]
}

export default function OperatorPage() {
  const [rooms, setRooms] = useState<RoomWithQueue[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [r, s] = await Promise.all([getRooms(), getSettings()])
    
    const roomsWithQ = await Promise.all(
      r.map(async (room) => {
        // Ambil antrian menunggu untuk kamar ini
        const waitingQueues = await getWaitingQueuesByRoom(room.id)
        
        // Ambil current queue jika ada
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
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
    const channel = supabase
      .channel('operator')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queues' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, loadData)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadData])

  async function handleCall(roomId: string) {
    setProcessing(roomId)
    await callNextQueue(roomId)
    await loadData()
    setProcessing(null)
  }

  async function handleComplete(roomId: string, queueId: string) {
    setProcessing(roomId)
    await completeQueue(queueId, roomId)
    await loadData()
    setProcessing(null)
  }

  const totalWaiting = rooms.reduce((sum, r) => sum + r.waitingQueues.length, 0)

  if (loading) return <div className="min-h-screen flex items-center justify-center">Memuat...</div>

  return (
    <div className="min-h-screen bg-church-cream">
      <header className="bg-church-burgundy text-white py-6 px-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/admin" className="opacity-70 hover:opacity-100">←</Link>
            <h1 className="text-2xl">Panel Operator</h1>
          </div>
          <div className="bg-white/20 px-4 py-1 rounded-full">
            Total {totalWaiting} antrian
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4">
        {rooms.length === 0 ? (
          <div className="card text-center py-12">
            <div className="text-5xl mb-4">🚪</div>
            <p className="text-gray-500 mb-4">Belum ada kamar. Buka pendaftaran dulu di Admin.</p>
            <Link href="/admin" className="btn-primary inline-block">Buka Admin</Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rooms.map(room => (
              <div key={room.id} className="card">
                {/* Header Kamar */}
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <span className="bg-church-sage text-white px-3 py-1 rounded-full text-sm">
                      Kamar {room.room_number}
                    </span>
                    {room.priest_name && (
                      <p className="text-sm text-gray-500 mt-1">{room.priest_name}</p>
                    )}
                  </div>
                  <div className="text-sm text-gray-500">
                    {room.waitingQueues.length} menunggu
                  </div>
                </div>

                {/* Current Queue */}
                {room.currentQueue ? (
                  <div className="text-center py-4 border-b mb-4">
                    <span className={`text-xs px-2 py-1 rounded ${
                      room.currentQueue.status === 'called' 
                        ? 'bg-amber-100 text-amber-700 animate-pulse' 
                        : 'bg-green-100 text-green-700'
                    }`}>
                      {room.currentQueue.status === 'called' ? 'Dipanggil' : 'Berlangsung'}
                    </span>
                    <div className="queue-number mx-auto my-3">{room.currentQueue.queue_number}</div>
                    <p className="font-medium text-lg">{room.currentQueue.name}</p>
                    <p className="text-sm text-gray-500">{room.currentQueue.wilayah}</p>
                    <button
                      onClick={() => handleComplete(room.id, room.currentQueue!.id)}
                      disabled={processing === room.id}
                      className="btn-success w-full mt-4"
                    >
                      ✓ Selesai
                    </button>
                  </div>
                ) : (
                  <div className="text-center py-6 border-b mb-4">
                    <div className="text-4xl text-gray-300 mb-2">🚪</div>
                    <p className="text-gray-500">Tidak ada yang sedang dilayani</p>
                    {room.waitingQueues.length > 0 && (
                      <button
                        onClick={() => handleCall(room.id)}
                        disabled={processing === room.id}
                        className="btn-primary w-full mt-4"
                      >
                        🔔 Panggil Berikutnya
                      </button>
                    )}
                  </div>
                )}

                {/* Waiting List untuk kamar ini */}
                <div>
                  <p className="text-sm text-gray-500 mb-2">Antrian di kamar ini:</p>
                  {room.waitingQueues.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {room.waitingQueues.map((q, i) => (
                        <div key={q.id} className={`flex items-center gap-2 p-2 rounded ${i === 0 ? 'bg-church-gold/10' : 'bg-gray-50'}`}>
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold ${
                            i === 0 ? 'bg-church-burgundy text-white' : 'bg-gray-300 text-gray-600'
                          }`}>
                            {q.queue_number}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{q.name}</p>
                            <p className="text-xs text-gray-500 truncate">{q.wilayah}</p>
                          </div>
                          <span className="text-xs text-gray-400">
                            ~{q.estimated_time}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 text-center py-2">
                      Tidak ada antrian
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
