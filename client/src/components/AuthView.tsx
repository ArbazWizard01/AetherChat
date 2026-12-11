import { BrandLogo } from "./BrandLogo";
import { ThemeSwitcher } from "./ThemeSwitcher";
import React, { useState } from "react";
import { Input, Button, Tabs, Typography, message } from "antd";
import { UserOutlined, LockOutlined, MailOutlined, EyeOutlined, EyeInvisibleOutlined } from "@ant-design/icons";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext.js";
import { API_BASE_URL } from "../config/api.js";

import {
  CenteredContainer,
  StyledCard,
  HeaderContainer,
  BrandTitle,
  StyledForm,
  FormFooter,
} from "./AuthView.styles.js";

const { Text } = Typography;
type AuthMode = "login" | "register";
type Credentials = { identifier?: string; username?: string; email?: string; password: string };

export const AuthView: React.FC<{ initialMode?: AuthMode }> = ({ initialMode = "login" }) => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const activeTab = initialMode;
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form] = StyledForm.useForm();

  const handleSubmit = async (values: Credentials) => {
    setLoading(true);
    try {
      const endpoint =
        activeTab === "login" ? "/auth/login" : "/auth/register";

      const payload =
        activeTab === "login"
          ? { identifier: values.identifier, password: values.password }
          : {
              username: values.username,
              email: values.email,
              password: values.password,
            };

      const response = await axios.post(`${API_BASE_URL}${endpoint}`, payload);

      if (activeTab === "login") {
        message.success({ key: "auth", content: "Welcome back to AetherChat." });
        login(response.data.token, response.data.user);
      } else {
        message.success({ key: "auth", content: "Account created. Sign in to continue." });
        navigate("/login");
      }
    } catch (error) {
      message.error({ key: "auth", content:
        (axios.isAxiosError(error) && error.response?.data?.error) || "Unable to connect. Try again shortly." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <CenteredContainer>
      <StyledCard>
        <div className="auth-theme"><ThemeSwitcher /></div>
        <HeaderContainer>
          <BrandLogo size={34} />
          <BrandTitle level={1}>{activeTab === "login" ? "Welcome back" : "Create your account"}</BrandTitle>
          <Text type="secondary">{activeTab === "login" ? "Sign in to pick up your conversations." : "Start chatting with friends and groups."}</Text>
        </HeaderContainer>

        <Tabs
          activeKey={activeTab}
          onChange={key => navigate(key === "register" ? "/register" : "/login")}
          centered
          items={[
            { label: "Sign In", key: "login" },
            { label: "Create Account", key: "register" },
          ]}
        />

        <StyledForm form={form} layout="vertical" onFinish={values => void handleSubmit(values as Credentials)} disabled={loading} requiredMark={false}>
          {activeTab === "login" ? (
            <StyledForm.Item
              name="identifier"
              label="Username or email"
              rules={[
                {
                  required: true,
                  message: "Enter your username or email.",
                },
              ]}
            >
              <Input
                prefix={<UserOutlined />}
                autoComplete="username"
                size="large"
              />
            </StyledForm.Item>
          ) : (
            <>
              <StyledForm.Item
                name="username"
                label="Username"
                rules={[
                  { required: true, whitespace: true, message: "Enter a username." },
                ]}
              >
                <Input
                  prefix={<UserOutlined />}
                  autoComplete="username"
                  size="large"
                />
              </StyledForm.Item>

              <StyledForm.Item
                name="email"
                label="Email address"
                rules={[
                  { required: true, message: "Enter your email address." },
                  {
                    type: "email",
                    message: "Enter a valid email address.",
                  },
                ]}
              >
                <Input
                  prefix={<MailOutlined />}
                  autoComplete="email"
                  inputMode="email"
                  size="large"
                />
              </StyledForm.Item>
            </>
          )}

          <StyledForm.Item
            name="password"
            label="Password"
            rules={[{ required: true, message: "Enter your password." }]}
          >
            <Input
              type={showPassword ? "text" : "password"}
              prefix={<LockOutlined />}
              autoComplete={activeTab === "login" ? "current-password" : "new-password"}
              suffix={<Button type="text" htmlType="button" size="small"
                aria-label={showPassword ? "Hide password" : "Show password"}
                icon={showPassword ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                onClick={() => setShowPassword(value => !value)}
              />}
              size="large"
            />
          </StyledForm.Item>

          <StyledForm.Item>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
            >
              {activeTab === "login" ? "Sign in" : "Create account"}
            </Button>
          </StyledForm.Item>
        </StyledForm>

        <FormFooter>
          <Link to="/">Back to AetherChat home</Link>
        </FormFooter>
      </StyledCard>
    </CenteredContainer>
  );
};
