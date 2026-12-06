import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import './NavBar.css'

const links = [
    { path: '/home',      label: 'Home' },
    { path: '/search',    label: 'Search' },
    { path: '/factcheck', label: 'FactCheck' },
    { path: '/settings',  label: 'Settings' },
    { path: '/about',     label: 'About Us' },
]

function NavBar() {
    const navigate = useNavigate()
    const { user, logout } = useAuth()
    const [menuOpen, setMenuOpen] = useState(false) // mobile menu

    const go = (path) => {
        setMenuOpen(false)
        navigate(path)
    }

    const handleLogout = () => {
        logout()
        go('/login')
    }

    return (
        <nav className={`nb-wrap ${menuOpen ? 'nb-open' : ''}`}>
            <p className="nb-logo" onClick={() => go('/')}>Fact<span>OS</span></p>

            <div className="nb-links">
                {links.map((l) => (
                    <a key={l.path} className="nb-link" onClick={() => go(l.path)}>{l.label}</a>
                ))}
            </div>

            <div className="nb-actions">
                {user ? (
                    <div className="nb-user">
                        <span className="nb-username">{user.firstName}</span>
                        <button className="nb-btn nb-btn--logout" onClick={handleLogout}>Sign out</button>
                    </div>
                ) : (
                    <button className="nb-btn" onClick={() => go('/login')}>Sign in</button>
                )}

                <button
                    className="nb-menu-btn"
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                    aria-expanded={menuOpen}
                >
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        {menuOpen
                            ? <path d="M6 6l12 12M18 6L6 18" />
                            : <path d="M4 7h16M4 12h16M4 17h16" />}
                    </svg>
                </button>
            </div>
        </nav>
    )
}

export default NavBar
