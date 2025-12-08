'use client'

import { useState, useEffect } from 'react'
import { supabase, registerQueue, getSettings, getRoomsWithStats, Queue, Settings, RoomWithStats } from '@/lib/supabase'
import Link from 'next/link'

export default function Home() {
  const [name, setName] = useState('')
  const [wilayah, setWilayah] = useState('')
  const [selectedRoom, setSelectedRoom] = useState<RoomWithStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [registered, setRegistered] = useState<Queue | null>(null)
  const [registeredRoom, setRegisteredRoom] = useState<RoomWithStats | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [rooms, setRooms] = useState<RoomWithStats[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    loadData()
    const channel = supabase
      .channel('home')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queues' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, loadData)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function loadData() {
    const s = await getSettings()
    setSettings(s)
    if (s) {
      const r = await getRoomsWithStats(s)
      setRooms(r)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !wilayah.trim()) {
      setError('Mohon lengkapi nama dan wilayah')
      return
    }
    if (!selectedRoom) {
      setError('Mohon pilih kamar pengakuan')
      return
    }
    if (!settings?.is_active) {
      setError('Pendaftaran belum dibuka')
      return
    }
    
    setLoading(true)
    setError('')
    
    // Hitung estimasi waktu baru (termasuk diri sendiri)
    const waitMinutes = selectedRoom.estimated_wait_minutes + (settings?.auto_duration || 5)
    const estimatedTime = new Date(Date.now() + waitMinutes * 60000)
      .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    
    const queue = await registerQueue(name.trim(), wilayah.trim(), selectedRoom.id, estimatedTime)
    if (queue) {
      setRegistered(queue)
      setRegisteredRoom(selectedRoom)
      setName('')
      setWilayah('')
      setSelectedRoom(null)
    } else {
      setError('Gagal mendaftar')
    }
    setLoading(false)
  }

  // Format durasi tunggu
  function formatWaitTime(minutes: number): string {
    if (minutes === 0) return 'Langsung dipanggil'
    if (minutes < 60) return `~${minutes} menit`
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return `~${hours} jam ${mins > 0 ? mins + ' menit' : ''}`
  }

  // Tampilan setelah berhasil daftar
  if (registered && registeredRoom) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md w-full text-center">
          <div className="text-green-600 text-5xl mb-4">✓</div>
          <h1 className="text-2xl text-church-burgundy mb-4">Pendaftaran Berhasil</h1>
          
          <p className="text-gray-600 mb-2">Nomor Antrian Anda</p>
          <div className="queue-number-lg mx-auto mb-4">{registered.queue_number}</div>
          
          {/* Info Kamar & Estimasi */}
          <div className="bg-church-gold/10 border border-church-gold/30 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-center gap-2 text-church-burgundy font-medium mb-2">
              <span>🚪</span>
              <span>Kamar {registeredRoom.room_number}</span>
              {registeredRoom.priest_name && (
                <span className="text-sm text-gray-600">({registeredRoom.priest_name})</span>
              )}
            </div>
            <div className="text-2xl font-bold text-church-burgundy">
              ⏰ Perkiraan: {registered.estimated_time}
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Estimasi waktu dapat berubah
            </p>
          </div>

          <div className="bg-gray-50 rounded-lg p-4 mb-6 text-left">
            <p className="text-sm text-gray-500">Nama</p>
            <p className="font-medium mb-2">{registered.name}</p>
            <p className="text-sm text-gray-500">Wilayah</p>
            <p className="font-medium">{registered.wilayah}</p>
          </div>

          <p className="text-sm text-gray-500 mb-4">
            Silakan menunggu di sekitar kamar {registeredRoom.room_number} hingga nomor Anda dipanggil
          </p>
          
          <button onClick={() => { setRegistered(null); setRegisteredRoom(null); loadData(); }} className="btn-primary w-full mb-2">
            Daftar Lagi
          </button>
          <Link href="/display" className="block text-church-burgundy hover:underline">
            Lihat Display Antrian
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <header className="bg-church-burgundy text-white py-8 px-4 text-center">
        <div className="text-4xl mb-2">✝</div>
        <h1 className="text-3xl mb-1">Pengakuan Dosa</h1>
        <p className="text-church-gold opacity-80">Sakramen Rekonsiliasi</p>
      </header>

      <main className="max-w-lg mx-auto p-4 -mt-4">
        <div className="card">
          {settings && (
            <div className={`mb-4 p-3 rounded-lg text-center text-sm ${
              settings.is_active 
                ? 'bg-green-50 text-green-700 border border-green-200' 
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}>
              {settings.is_active ? (
                <span>✓ Pendaftaran Dibuka ({settings.start_time} - {settings.end_time})</span>
              ) : (
                <span>✗ Pendaftaran Belum Dibuka</span>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Masukkan nama"
                className="input-field"
                disabled={!settings?.is_active}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Wilayah / Lingkungan
              </label>
              <input
                type="text"
                value={wilayah}
                onChange={(e) => setWilayah(e.target.value)}
                placeholder="Contoh: Wilayah St. Paulus"
                className="input-field"
                disabled={!settings?.is_active}
              />
            </div>

            {/* Pilihan Kamar */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Pilih Kamar Pengakuan
              </label>
              
              {rooms.length === 0 ? (
                <div className="text-center py-4 text-gray-500 bg-gray-50 rounded-lg">
                  Belum ada kamar tersedia
                </div>
              ) : (
                <div className="space-y-2">
                  {rooms.map(room => (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoom(room)}
                      disabled={!settings?.is_active}
                      className={`w-full p-4 rounded-lg border-2 text-left transition-all ${
                        selectedRoom?.id === room.id
                          ? 'border-church-burgundy bg-church-burgundy/5'
                          : 'border-gray-200 hover:border-church-gold'
                      } disabled:opacity-50`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${
                            selectedRoom?.id === room.id ? 'bg-church-burgundy' : 'bg-gray-400'
                          }`}>
                            {room.room_number}
                          </div>
                          <div>
                            <div className="font-medium">
                              Kamar {room.room_number}
                              {room.priest_name && (
                                <span className="text-sm text-gray-500 ml-2">
                                  ({room.priest_name})
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-gray-500">
                              {room.waiting_count} orang menunggu
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-lg font-bold text-church-burgundy">
                            {room.next_available_time}
                          </div>
                          <div className="text-xs text-gray-500">
                            {formatWaitTime(room.estimated_wait_minutes)}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Info kamar terpilih */}
            {selectedRoom && (
              <div className="bg-church-gold/10 border border-church-gold/30 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm text-gray-600">Anda memilih:</span>
                    <div className="font-medium">Kamar {selectedRoom.room_number}</div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm text-gray-600">Perkiraan dipanggil:</span>
                    <div className="text-xl font-bold text-church-burgundy">
                      ~{new Date(Date.now() + (selectedRoom.estimated_wait_minutes + (settings?.auto_duration || 5)) * 60000)
                        .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm text-center">
                {error}
              </div>
            )}
            
            <button
              type="submit"
              disabled={loading || !settings?.is_active || !selectedRoom}
              className="btn-primary w-full"
            >
              {loading ? 'Mendaftar...' : 'Daftar Antrian'}
            </button>
          </form>
        </div>

        <div className="mt-6 flex justify-center gap-4 text-sm">
          <Link href="/display" className="text-church-burgundy hover:underline">Display</Link>
          <span className="text-gray-300">|</span>
          <Link href="/admin" className="text-church-burgundy hover:underline">Admin</Link>
          <span className="text-gray-300">|</span>
          <Link href="/operator" className="text-church-burgundy hover:underline">Operator</Link>
        </div>
      </main>
    </div>
  )
}
