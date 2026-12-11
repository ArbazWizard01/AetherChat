import styled, { keyframes } from "styled-components";
import { Card, Form, Typography } from "antd";

const { Title } = Typography;
const enter = keyframes`from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); }`;

export const CenteredContainer = styled.div`
  width: 100%;
  padding: max(24px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom));
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  align-items: center;
  background: radial-gradient(ellipse at 20% 15%, var(--accent-soft), transparent 47%),
    radial-gradient(ellipse at 85% 100%, var(--accent-soft), transparent 44%), var(--bg);
`;

export const StyledCard = styled(Card)`
  width: 440px;
  max-width: 100%;
  position: relative;
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: 0 22px 68px rgba(7, 16, 46, 0.15);
  border-radius: 20px;
  .ant-card-body { padding: 28px clamp(18px, 5vw, 34px); }
  .auth-theme { display: flex; justify-content: flex-end; }
  .ant-tabs-nav { margin-bottom: 18px; }
  @media (prefers-reduced-motion: no-preference) { animation: ${enter} 200ms ease-out; }
`;

export const HeaderContainer = styled.div`
  text-align: center;
  margin: 12px 0 16px;
  .brand-logo { font-size: 19px; }
`;

export const BrandTitle = styled(Title)`
  && {
    margin: 14px 0 5px;
    font-size: clamp(26px, 6vw, 34px);
    letter-spacing: -0.045em;
    color: var(--text);
  }
`;

export const StyledForm = styled(Form)`
  .ant-form-item { margin-bottom: 16px; }
  .ant-form-item-label > label { font-weight: 600; }
  .ant-input-affix-wrapper { min-height: 46px; border-color: var(--border); }
  .ant-input-prefix { color: var(--muted); margin-inline-end: 9px; }
  .ant-input-affix-wrapper:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
  .ant-form-item-explain-error { color: var(--danger); }
  .ant-btn-primary { min-height: 46px; font-weight: 600; background: #355fc8; }
`;

export const FormFooter = styled.div`
  text-align: center;
  font-size: 13px;
  a { color: var(--accent); }
`;
