"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useRequireAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { License, Download, Key, Shield, Clock } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { licenseApi } from "@/lib/api";
import { License } from "@/types";
import { cn } from "@/lib/utils";

export default function Dashboard() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const router = useRouter();
  const [licenses, setLicenses] = useState<License[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!authLoading) {
      fetchLicenses();
    }
  }, [authLoading]);

  const fetchLicenses = async () => {
    try {
      const response = await licenseApi.getMyLicenses();
      setLicenses(response.data.licenses || []);
    } catch (error) {
      console.error("Erro ao carregar licenças:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const downloadExtension = () => {
    window.open("/extension.zip", "_blank");
  };

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-50 dark:bg-dark-950 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-dark-900 dark:text-white">
            Olá, {user?.name || user?.email?.split("@")[0]}!
          </h1>
          <p className="text-dark-600 dark:text-dark-400 mt-1">
            Gerencie suas licenças e baixe a extensão Corvo Lovable
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-5 w-5" />
                Extensão Corvo
              </CardTitle>
              <CardDescription>Baixe a extensão para Chrome/Edge</CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" onClick={downloadExtension} size="lg">
                <Download className="mr-2 h-4 w-4" />
                Baixar Extensão
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <License className="h-5 w-5" />
                Minhas Licenças
              </CardTitle>
              <CardDescription>{licenses.length} licença(s) ativa(s)</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {licenses.length === 0 ? (
                  <p className="text-center text-dark-500 dark:text-dark-400 py-4">
                    Nenhuma licença ativa encontrada
                  </p>
                ) : (
                  licenses.map((license) => (
                    <div
                      key={license.id}
                      className={cn(
                        "p-4 rounded-lg border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800",
                        license.status === "EXPIRED" && "opacity-50"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary-100 dark:bg-primary-900/30 rounded-lg">
                            <License className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                          </div>
                          <div>
                            <p className="font-medium text-dark-900 dark:text-white">
                              {license.plan?.name || "Plano"}
                            </p>
                            <p className="text-sm text-dark-500 dark:text-dark-400 font-mono text-xs">
                              {license.key}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "px-2 py-1 text-xs font-medium rounded-full",
                              license.status === "ACTIVE"
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                : license.status === "EXPIRED"
                                ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                                : "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
                            )}
                          >
                            {license.status}
                          </span>
                        </div>
                      </div>
                      {license.expiresAt && (
                        <div className="mt-2 flex items-center gap-2 text-sm text-dark-500 dark:text-dark-400">
                          <Clock className="h-4 w-4" />
                          <span>Expira em {format(new Date(license.expiresAt), "dd/MM/yyyy", { locale: ptBR })}</span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Segurança
              </CardTitle>
              <CardDescription>Proteja sua conta</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button variant="outline" className="w-full justify-start" onClick={() => router.push("/profile")}>
                <Key className="mr-2 h-4 w-4" />
                Alterar Senha
              </Button>
              <Button variant="outline" className="w-full justify-start" onClick={() => router.push("/profile")}>
                <Shield className="mr-2 h-4 w-4" />
                Verificar Sessões
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}