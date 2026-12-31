import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, CheckCircle2, FileText, LockKeyhole, ShieldCheck, Sparkles, Upload, X } from 'lucide-react'
import { apiRequest } from '../lib/api'

export default function ResumeUpload() {
  const [resume, setResume] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)
  useEffect(() => {
    let active = true
    apiRequest('/me/resume')
      .then(({ resume: currentResume }) => { if (active) setResume(currentResume) })
      .catch((error) => { if (active) setUploadError(error.message) })
    return () => { active = false }
  }, [])

  const processFile = async (file) => {
    if (!file) return
    const allowed = /\.(pdf|doc|docx)$/i.test(file.name)
    if (!allowed) {
      setUploadError('Please choose a PDF, DOC, or DOCX file.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Your resume needs to be smaller than 10 MB.')
      return
    }
    setBusy(true)
    setUploadError('')
    const body = new FormData()
    body.append('resume', file)
    try {
      const result = await apiRequest('/me/resume', { method: 'POST', body })
      setResume(result.resume)
    } catch (error) {
      setUploadError(error.message)
    } finally {
      setBusy(false)
    }
  }
  const removeResume = async () => {
    setBusy(true)
    setUploadError('')
    try {
      await apiRequest('/me/resume', { method: 'DELETE' })
      setResume(null)
      if (inputRef.current) inputRef.current.value = ''
    } catch (error) {
      setUploadError(error.message)
    } finally {
      setBusy(false)
    }
  }
  return <div className="content-stack resume-upload-page"><div className="resume-layout"><section className="panel upload-panel"><div className="resume-panel-head"><span className="resume-large-icon"><FileText size={22} /></span><div><h2>Your next opportunity starts here</h2><p>A current resume helps us make your recommendations feel like you.</p></div></div><label className={`dropzone ${dragging ? 'dropzone-active' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void processFile(event.dataTransfer.files[0]) }}><input ref={inputRef} type="file" accept=".pdf,.doc,.docx" aria-label="Upload your resume" onChange={(event) => { void processFile(event.target.files?.[0]); event.target.value = '' }} /><span className="upload-circle"><Upload size={19} /></span><strong>Drop your resume here, or <em>browse files</em></strong><span>PDF, DOC, or DOCX · Up to 10 MB</span><small>Your resume stays private and belongs to you.</small></label>{uploadError && <p className="form-error upload-error" role="alert">{uploadError}</p>}{resume?.name && <div className="uploaded-file"><span className="uploaded-file-icon"><FileText size={18} /></span><div><strong>{resume.name}</strong><span>{formatBytes(resume.size)} · Ready for a refresh</span></div><button className="icon-button" onClick={removeResume} disabled={busy} aria-label="Remove resume"><X size={16} /></button></div>}<div className="upload-trust"><span><ShieldCheck size={14} /> Private by design</span><span><CheckCircle2 size={14} /> Always in your control</span><span><LockKeyhole size={14} /> Never shared without you</span></div><div className="upload-actions">{resume?.name && <Link className="button button-primary" to="/resume-analysis">Take a look inside <ArrowRight size={15} /></Link>}<button className="button button-secondary" onClick={() => inputRef.current?.click()} disabled={busy}><Upload size={15} />{busy ? 'Saving…' : resume?.name ? 'Replace resume' : 'Choose a file'}</button></div></section><aside className="resume-aside"><div className="panel resume-hint"><div className="resume-hint-icon"><Sparkles size={16} /></div><h3>A resume is just the beginning.</h3><p>We look beyond titles and keywords to find the experience and strengths that make you stand out.</p><ul><li><Check size={14} /> Your transferable strengths</li><li><Check size={14} /> Skills worth showing off</li><li><Check size={14} /> Opportunities that feel right</li></ul></div><div className="privacy-note"><LockKeyhole size={15} /><span><b>Your story stays yours.</b><br />Your resume is private and can be removed whenever you like.</span></div></aside></div></div>
}

function formatBytes(bytes = 0) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
