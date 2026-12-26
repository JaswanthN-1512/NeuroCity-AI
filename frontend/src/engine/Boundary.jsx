import { Component } from 'react'
export default class Boundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed)
      return (
        <div className="loading">
          <h2>Unable to load the 3D city</h2>
          <p>Check WebGL 2 and the local server, then reload.</p>
          <button className="cta" onClick={() => location.reload()}>
            Retry
          </button>
        </div>
      )
    return this.props.children
  }
}
