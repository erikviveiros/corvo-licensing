import { cn } from "@/lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {}

const Card = ({ className, ...props }: CardProps) => {
  return (
    <div className={cn("rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 shadow-sm", className)} {...props} />
  );
};

const CardHeader = ({ className, ...props }: CardProps) => {
  return <div className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />;
};

const CardTitle = ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => {
  return <h3 className={cn("text-2xl font-semibold leading-none tracking-tight", className)} {...props} />;
};

const CardDescription = ({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => {
  return <p className={cn("text-sm text-dark-500 dark:text-dark-400", className)} {...props} />;
};

const CardContent = ({ className, ...props }: CardProps) => {
  return <div className={cn("p-6 pt-0", className)} {...props} />;
};

const CardFooter = ({ className, ...props }: CardProps) => {
  return <div className={cn("flex items-center p-6 pt-0", className)} {...props} />;
};

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent };