import {useRef} from 'react'

type Device = {
  device: string
  platform: string
  received?: number | null
  status?: 'Online' | 'Offline'
}

type AccountProps = {devices: Device[]} & (
  | {demo: true}
  | {demo?: false, session: {email?: string, owner: string}, logout: () => void}
)

export function AccountPanel(props: AccountProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button className="account-open" onClick={() => dialog.current?.showModal()}>
      {props.demo ? 'Demo · Account' : 'Account'}
    </button>
    <dialog className="account-panel" ref={dialog} aria-labelledby="account-heading">
      <form method="dialog"><button>Close</button></form>
      <h2 id="account-heading">Account</h2>
      <p>{props.demo ? 'Demo only · No signed-in account' : props.session.email || props.session.owner}</p>
      <h3>{props.demo ? 'Sample devices' : 'Connected devices'}</h3>
      {!props.devices.length && <p>No devices to show.</p>}
      {props.devices.map(({device, platform, received, status}) =>
        <section key={device}>
          <strong>{platform}</strong> · {status ?? 'Unknown'}
          {device !== platform && <small>{device}</small>}
          <small>Last sync · {received && received > 0 && Number.isFinite(new Date(received).getTime())
            ? new Date(received).toLocaleString('en-US') : 'Unknown'}</small>
        </section>)}
      {!props.demo && <button onClick={props.logout}>Sign out</button>}
    </dialog>
  </>
}
