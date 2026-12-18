"use client";

import {useAuth} from '@/components/AuthProvider'
import LoginModal from '@/components/LoginModal'
import AddToPlaylistModal from '@/components/AddToPlaylistModal'
import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link'
import FavoriteButton from '@/components/FavoriteButton'

//URLからYouTube IDを抽出する関数
const extractYoutubeId = (url: string) => {
  if (!url) return null;

  // 1. まずは一般的なYouTube URLのパターンを試す
  const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const matches = url.match(regex);

  if (matches && matches[1]) {
    return matches[1];
  }

  // 2. パターンに漏れた場合でも、11桁のIDが直接入力されている可能性を考慮
  // (IDは英数字、ハイフン、アンダースコアの組み合わせ)
  if (url.length === 11) {
    return url;
  }

  return null;
};

type Video = {
  id: number;
  youtube_id: string;
  title: string;
  artist_name: string;
  instrument: string;
  created_at: string;
};

export default function Home() {
  const [searchWord, setSearchWord] = useState("");
  const [videos, setVideos] = useState<Video[]>([]);
  const [selectedInstrument, setSelectedInstrument] = useState("all");
  const [newVideo, setNewVideo] = useState({
    youtube_id: "",
    title: "",
    artist_name: "",
    instrument: ""
  });
  const [sortType, setSortType] = useState('newest');
  const [displayCount, setDisplayCount] = useState(10);
  const [searchedWord, setSearchedWord] = useState("");
  const {user} = useAuth()
  const [showLoginModal,setShowLoginModal] =useState(false)
  const [favorites,setFavorites] = useState<string[]>([])
  // ログアウト中は前のユーザーのお気に入りを見せない
  const visibleFavorites = user ? favorites : []
  const [playlistTargetVideo, setPlaylistTargetVideo] = useState<{
    youtube_id: string
    title: string
    artist_name: string
    instrument: string
  } | null>(null)

  //並び替え
  const processedVideos = useMemo(() => {
    if (!Array.isArray(videos)) return [];

    const result = [...videos];

    result.sort((a, b) => {
      if (sortType === 'newest') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortType === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortType === 'title') return a.title.localeCompare(b.title, 'ja');
      if (sortType === 'artist') return a.artist_name.localeCompare(b.artist_name, 'ja');
      return 0;
    });
    return result;
  }, [videos, sortType]);

  const visibleVideos = processedVideos.slice(0, displayCount);

  const homeRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  //スクロール関数
  const scrollTo = (ref: React.RefObject<HTMLDivElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth' });
  };
  const handleSubmit = async (e: React.FormEvent) => {
    console.log("新規登録を開始します")
    e.preventDefault();

    console.log("入力されたURL:", newVideo.youtube_id);
    const videoId = extractYoutubeId(newVideo.youtube_id);
    console.log("抽出されたID:", videoId); // ここが null だと弾かれます

    if (!videoId) {
      alert(`YouTube IDを抽出できませんでした。\n入力: ${newVideo.youtube_id}`);
      return;
    }

    const submitData = {
      ...newVideo,
      youtube_id: videoId //youtube_idに上書き
    };

    try {
      const response = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submitData),

      });

      if (response.ok) {
        alert("登録完了");
        setNewVideo({ youtube_id: "", title: "", artist_name: "", instrument: "Guitar" });
        //登録後再読み込み
        const res = await fetch('/api/videos');
        const data = await res.json();
        setVideos(data);
      }
    } catch (error) {
      console.error("登録失敗", error);
    }
  }

  //画面が表示されたとき
  useEffect(() => { //useEffectにより変更によるリロードを最小限に抑える
    const fetchVideos = async () => {
      try {
        const response = await fetch('/api/videos');
        const data = await response.json(); //レスポンスをjson形式で「data」に保存する
        setVideos(data); //取得したデータを状態変数のvideosに入れる
      } catch (error) {
        console.error("データの取得に失敗しました(page.tsxより)", error);
      }
    };
    fetchVideos();
  }, []); 

  //お気に入り一覧の取得（ログイン時のみ）
  useEffect(() => {
    if (!user) return
    const fetchFavorites = async () => {
      
      const res = await fetch('/api/favorites')
      const data = await res.json()
      
      if(Array.isArray(data)) setFavorites(data)
    }
    fetchFavorites()
  },[user])
  
  const handleFavoriteToggle = async (videoId :string) => {
    if(!user){
      setShowLoginModal(true)
      return
    }
    const isFavorited = visibleFavorites.includes(videoId)

    if(isFavorited){ //お気に入りに入っているとき
      //prev:更新前　filter:条件検索
      setFavorites(prev => prev.filter(id => id !==videoId))
      await fetch('/api/favorites',{
        method:'DELETE',
        headers:{ 'Content-Type' : 'application/json'},
        body: JSON.stringify({ youtube_id: videoId }),
      })
    } else{ //お気に入りに入っていないとき
      setFavorites(prev => [...prev, videoId])
      await fetch('/api/favorites',{
        method: 'POST',
        headers: {'Content-Type' : 'application/json'},
        body: JSON.stringify({ youtube_id:videoId}),
      })
    

    }
  }

  const handleReset = async () => {
    setSearchWord("");
    setSearchedWord("");
    setSelectedInstrument("all");
    setSortType("newest");
    setDisplayCount(10);
    const res = await fetch('/api/videos');
    const data = await res.json();
    setVideos(data);
    scrollTo(homeRef);
  };

  const handleSearch = async (type: 'title' | 'artist', word?: string) => {
    const query = word ?? searchWord;
    if (!query) {
      const res = await fetch('/api/videos');
      const data = await res.json();
      setVideos(data);
      setSearchedWord("");
      return;
    }
    try {
      const res = await fetch(`/api/videos?search=${query}&type=${type}&instrument=${selectedInstrument}`);
      const data = await res.json();
      setVideos(data);
      setSearchedWord(query);
    } catch (error) {
      console.error("検索に失敗しました", error);
    }
  };
  return (
    <div ref={homeRef} className="min-h-screen bg-[#fcfcfc] text-gray-900 front-sans">
      <header ref={homeRef} className="bg-white border-b top-0 z-10">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 sm:py-4 flex justify-between items-center">
          {/*ロゴ画像 */}
          <button
            onClick={handleReset}
            className="hover:opacity-80 transition-opacity cursor-pointer focus:outline-none"
          >
            <img
              src="/logo.png"
              alt="TABTube Logo"
              width={150}
              height={40}
              className="h-8 sm:h-12 w-auto object-contain mr-2 sm:mr-10"
            />
          </button>

          {/*ヘッダーボタン */}
          <nav className="flex flex-1 gap-2 sm:gap-4 text-xs sm:text-[15px] font-medium text-gray-600">
            <button onClick={handleReset} className="hover:text-pink-600 transition cursor-pointer">ホーム</button>
            <button onClick={() => { setSortType('newest'); scrollTo(listRef) }} className="hover:text-pink-600 transition cursor-pointer">新着動画</button>
            <button onClick={() => scrollTo(formRef)} className="hover:text-pink-600 transition cursor-pointer">新規登録</button>
          </nav>
          <div className="relative">
            {user ?(
              <Link href="/mypage">
                <button className="text-xs sm:text-[15px] bg-pink-300 text-white px-2 py-1.5 sm:py-2.5 rounded-lg font-bold hover:bg-purple-500 transition">マイページ</button>
              </Link>
            ):(<button 
            onClick={() => setShowLoginModal(true)}
            className="text-xs sm:text-[15px] bg-pink-300 text-white px-2 py-1.5 sm:py-2.5 rounded-lg font-bold hover:bg-purple-500 transition">ログイン</button>)}
            {showLoginModal && <LoginModal onClose={() => setShowLoginModal(false)}/>}
          </div>
          {playlistTargetVideo && (
            <AddToPlaylistModal
              video={playlistTargetVideo}
              onClose={() => setPlaylistTargetVideo(null)}
            />
          )}
          
        </div>
      </header>
      <main className="mb-16">
        {/* 検索セクション */}
        <section className="mb-16">
          <div className="max-w-4xl mx-auto px-4 py-8">
            <div className="flex flex-col sm:relative sm:flex-row sm:items-center gap-2 sm:gap-0">
              <div className="group relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
                  <svg
                    className="h-5 w-5 text-gray-400 group-focus-within:text-pink-500 transition-colors"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                  </svg>
                </div>
                <input
                  type="text"
                  value={searchWord}
                  onChange={(e) => setSearchWord(e.target.value)}
                  placeholder="曲名/アーティスト名を入力..."
                  className="w-full bg-[#f7f8f9] border border-transparent rounded-full py-3 sm:py-4 pl-14 pr-6 sm:pr-56 text-base sm:text-lg outline-none focus:bg-white focus:border-gray-200 focus:ring-4 focus:ring-pink-500 transition-all placeholder-gray-400 text-gray-700"
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch('title')}
                />
              </div>
              <div className="flex gap-1 sm:absolute sm:right-2">
                <button
                  onClick={() => handleSearch('title')}
                  className="flex-1 sm:flex-none bg-pink-300 text-white px-2 py-2.5 rounded-lg text-sm font-bold hover:bg-purple-500 transition">曲名で検索</button>
                <button
                  onClick={() => handleSearch('artist')}
                  className="flex-1 sm:flex-none bg-pink-300 text-white px-2 py-2.5 rounded-lg text-sm font-bold hover:bg-purple-500 transition"
                >
                  アーティスト名で検索
                </button>
              </div>

            </div>
          </div>
          <div className="mt-6 flex gap-8 justify-center">
            {[
              { id: 'all', label: 'すべて' },
              { id: 'Guitar', label: 'ギター' },
              { id: 'Bass', label: 'ベース' }
            ].map((item) => (
              <label key={item.id} className="flex items-center gap-2 cursor-pointer group">
                <input
                  type="radio"
                  name="instrument"
                  className="w-4 h-4 accent-pink-600 cursor-pointer"
                  checked={selectedInstrument == item.id}
                  onChange={() => setSelectedInstrument(item.id)}
                />
                <span className="text-sm font-medium text-gray-600 group-hover:text-pink-600">
                  {item.label}
                </span>
              </label>
            ))}
          </div>
        </section>
        {/*動画一覧 */}
        <section className="mb-20 px-4">

          <div ref={listRef} className="flex items-end justify-between mb-8">
            <h3 className="text-2xl font-bold flex items-center gap-3">
              <span className="w-1.5 h-7 bg-purple-600 rounded-full"></span>
              TAB譜 一覧
            </h3>

            {/*並び替え*/}
            <div>
              <span>並び替え:</span>
              <select
                value={sortType}
                onChange={(e) => setSortType(e.target.value)}
              >
                <option value="newest">新しい順</option>
                <option value="oldest">古い順</option>
                <option value="title">曲名順</option>
                <option value="artist">アーティスト順</option>
              </select>
            </div>

          </div>
          {searchedWord && <p>{searchedWord}の検索結果</p>}
          {/*動画リスト */}
          <div className="grid gap-4">
            {visibleVideos.map((video) => (
              <div
                key={video.id}
                className="flex items-center gap-2 sm:gap-4 p-3 sm:p-4 bg-white hover:bg-purple-50/30 rounded-2xl transition-all border border-gray-800 hover:shadow-md group">
                {/* サムネイル */}
                <div className="relative w-28 h-20 sm:w-48 sm:h-28 flex-shrink-0 overflow-hidden rounded-xl shadow-sm">
                  <a href={`https://youtu.be/${video.youtube_id}`} target="_blank" rel="noopener noreferrer">
                    <img
                      src={`https://img.youtube.com/vi/${video.youtube_id}/mqdefault.jpg`}
                      alt={video.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 hover:shadow-md group"
                    />
                  </a>
                </div>
                {/* 情報 + 練習ボタン */}
                <Link href={"/video/" + video.youtube_id} className="flex-1 flex items-center gap-2 sm:gap-4 min-w-0">
                  <div className="flex-1 space-y-1 min-w-0">
                    <h3 className="font-bold text-sm sm:text-lg truncate">{video.title}</h3>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSearchWord(video.artist_name);
                        handleSearch('artist', video.artist_name);
                        scrollTo(homeRef);
                      }}
                      className="text-gray-500 truncate hover:text-pink-500 hover:underline cursor-pointer transition text-left">{video.artist_name}</button>
                    <p className="inline-block bg-pink-500 text-white px-2 py-1 rounded-lg font-bold text-sm">{video.instrument}</p>
                    <FavoriteButton
                    videoId={video.youtube_id}
                    isFavorited={visibleFavorites.includes(video.youtube_id)}
                    onToggle={handleFavoriteToggle}
                    ></FavoriteButton>
                    <button
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        if (!user) { setShowLoginModal(true); return }
                        setPlaylistTargetVideo(video)
                      }}
                      className="text-lg transition-transform hover:scale-125"
                      aria-label="プレイリストに追加"
                    >
                      ＋
                    </button>
                  </div>
                  <div className="flex-shrink-0">
                    <button className="px-3 py-2 sm:px-5 sm:py-3 bg-pink-400 text-white rounded-xl text-xs sm:text-base font-bold hover:bg-purple-600 transition shadow-sm whitespace-nowrap hover:shadow-md group">
                      この動画で練習 →
                    </button>
                  </div>
                </Link>
              </div>
            ))}
            {processedVideos.length > displayCount && (
              <div className="mt-10 text-center">
                <button
                  onClick={() => setDisplayCount(prev => prev + 10)}
                  className="px-8 py-3 border border-purple-200 text-pink-600 rounded-full font-bold hover:bg-purple-50 transition"
                >
                  表示数を増やす(残り{processedVideos.length - displayCount} 件)
                </button>
              </div>
            )}
          </div>

        </section>
        {/*新規登録フォームセクション*/}
        <section className="mt-20 mb-32 px-4">
          <div ref={formRef} className="text-center mb-10">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">お探しの曲が見つかりませんか？</h2>
            <p className="text-gray-500">新しいTAB譜動画を登録しましょう！</p>
          </div>
          <div className="max-w-2xl mx-auto bg-white p-4 sm:p-8 rounded-3xl border border-gray-100 shadow-xl shadow-purple-500/5">
            <div className="flex items-center gap-2 mb-8 pb-4 border-b border-gray-50">

              <h3 className="font-bold text-lg text-gray-800">【新規登録フォーム】</h3>
            </div>
            <form onSubmit={handleSubmit} >
              {/*URL*/}
              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700 ml-1">YouTubeリンク/動画ID</label>
                <input
                  type="text"
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-5 py-4 rounded-2xl bg-gray-50 border border-transparent outline-none focus:bg-white focus:border-pink-300 focus:ring-4 focus:ring-purple-50 transition-all placeholder-gray-400"
                  value={newVideo.youtube_id}
                  onChange={(e) => setNewVideo({ ...newVideo, youtube_id: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/*曲名*/}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-700 ml-1">曲名</label>
                  <input
                    type="text"
                    placeholder="曲名"
                    className="w-full px-5 py-4 rounded-2xl bg-gray-50 border border-transparent outline-none focus:bg-white focus:border-pink-300 focus:ring-4 focus:ring-purple-50 transition-all"
                    value={newVideo.title}
                    onChange={(e) => setNewVideo({ ...newVideo, title: e.target.value })}
                    required
                  />
                </div>
                {/*アーティスト名*/}
                <div>
                  <label className="text-sm font-bold text-gray-700 ml-1">アーティスト名</label>
                  <input
                    type="text"
                    placeholder="アーティスト名"
                    className="w-full px-5 py-4 rounded-2xl bg-gray-50 border border-transparent outline-none focus:bg-white focus:border-pink-300 focus:ring-4 focus:ring-purple-50 transition-all"
                    value={newVideo.artist_name}
                    onChange={(e) => setNewVideo({ ...newVideo, artist_name: e.target.value })}
                    required
                  />
                </div>
              </div>
              {/*楽器*/}
              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700 ml-1">楽器</label>
                <select
                  className="w-full px-5 py-4 rounded-2xl bg-gray-50 border border-transparent outline-none focus:bg-white focus:border-pink-300 focus:ring-4 focus:ring-purple-50 transition-all appearance-none cursor-pointer"
                  value={newVideo.instrument}
                  onChange={(e) => setNewVideo({ ...newVideo, instrument: e.target.value })}
                >
                  <option value="" disabled>楽器を選択してください</option>
                  <option value="Guitar">ギター</option>
                  <option value="Bass">ベース</option>

                </select>

              </div>
              <div className="pt-4">
                <button type="submit" className="w-full py-4 bg-pink-300 text-white rounded-2xl font-bold text-lg hover:bg-purple-600 transition-all shadow-lg hover:shadow-purple-200 active:scale-[0.98]">
                  登録
                </button>
              </div>





            </form>

          </div>

        </section>
      </main>
    </div>
  );
}