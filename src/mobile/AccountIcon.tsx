const paths = {
  account:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-1a8 6 0 0 1 16 0v1',
  close:'M6 6l12 12M18 6 6 18',
  exit:'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m-1-9h12m-5-5 5 5-5 5'
}

export function AccountIcon({name}:{name:keyof typeof paths}) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]}/>
  </svg>
}
