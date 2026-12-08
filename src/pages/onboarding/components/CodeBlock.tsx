import { useEffect, useRef, useState } from 'react'
import { Box, Button } from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import CheckIcon from '@mui/icons-material/Check'
import Prism from 'prismjs'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-go'
import 'prismjs/components/prism-bash'
import 'prismjs/themes/prism-tomorrow.css'

interface CodeBlockProps {
  code: string
  language?: string
  /** What gets copied, if different from what's shown (e.g. a masked secret). */
  copyText?: string
}

export const CodeBlock = ({ code, language = 'javascript', copyText }: CodeBlockProps): JSX.Element => {
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    if (ref.current) Prism.highlightElement(ref.current)
  }, [code, language])

  const handleCopy = async (): Promise<void> => {
    await navigator.clipboard.writeText(copyText ?? code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Box sx={{ borderRadius: 2, bgcolor: '#14171c', overflow: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
        <Box
          component="pre"
          sx={{
            m: 0,
            p: 2,
            flexGrow: 1,
            minWidth: 0,
            overflowX: 'auto',
            fontSize: 13,
            lineHeight: 1.6,
            bgcolor: 'transparent',
          }}
        >
          <code ref={ref} className={`language-${language}`}>
            {code}
          </code>
        </Box>
        <Button
          size="small"
          onClick={(): void => void handleCopy()}
          startIcon={copied ? <CheckIcon /> : <ContentCopyIcon />}
          sx={{ flexShrink: 0, m: 1, color: 'grey.400', '&:hover': { color: 'primary.light' } }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </Box>
    </Box>
  )
}
